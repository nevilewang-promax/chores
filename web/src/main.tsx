import {StrictMode,useCallback,useEffect,useRef,useState} from 'react'
import type {FormEvent,ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import type {Session} from '@supabase/supabase-js'
import {api,auth,errorText} from './api'
import type {Action, HomeState} from './api'
import {LivingRoom,Stats} from './LivingRoom'
import {Scene} from './Scene'
import {Tasks} from './Tasks'
import {TaskRewards} from './TaskRewards'
import {Publish} from './Publish'
import {Sheet} from './Sheet'
import {QuickTask} from './TaskEditor'
import './styles.css'

type Tab = 'living'|'tasks'|'library'
type MenuPage = 'menu'|'profile'|'stats'
const tabs: {id:Tab; label:string; icon:ReactNode}[] = [
  {id:'living',label:'主页',icon:'⌂'},
  {id:'tasks',label:'领任务',icon:'❧'},
  {id:'library',label:'家务库',icon:
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" focusable="false">
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
    </svg>},
]

function AuthForm() {
  const [signup,setSignup] = useState(false)
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!auth) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email')).trim()
    const password = String(form.get('password'))
    setBusy(true)
    setNotice('')
    setError('')
    try {
      if (signup) {
        const {data,error} = await auth.signUp({
          email,
          password,
          options:{
            emailRedirectTo:new URL(import.meta.env.BASE_URL,window.location.origin).href,
            data:{name:String(form.get('name')).trim()},
          },
        })
        if (error) throw error
        if (!data.session) setNotice('请打开邮件中的确认链接，然后回来登录。')
      } else {
        const {error} = await auth.signInWithPassword({email,password})
        if (error) throw error
      }
    } catch (error) {
      setError(errorText(error))
    } finally {
      setBusy(false)
    }
  }
  return <main className="welcome" aria-label="家务小屋">
    <Scene placements={{plant:'small-plant',wall:'wall-print',floor:'rug'}}/>
    <form className="panel stack" onSubmit={submit}>
      {!auth && <p className="error" role="alert">登录服务尚未配置。</p>}
      {signup && <label>昵称<input name="name" autoComplete="nickname" required maxLength={60}/></label>}
      <label>邮箱<input name="email" type="email" autoComplete="email" required/></label>
      <label>密码<input name="password" type="password" minLength={signup ? 6 : undefined} autoComplete={signup?'new-password':'current-password'} required/></label>
      {notice && <p role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy||!auth}>{signup?'注册':'登录'}</button>
      <button type="button" className="text-button" disabled={busy} onClick={()=>{setSignup(!signup);setNotice('');setError('')}}>{signup?'已有账号，去登录':'创建账号'}</button>
    </form>
  </main>
}

function Setup({run,busy}:{run:Action;busy:boolean}) {
  const [create,setCreate] = useState(true)
  const [value,setValue] = useState('')
  return <>
    <Scene placements={{plant:'small-plant'}}/>
    <section className="panel stack">
      <div className="segmented">
        <button aria-pressed={create} onClick={()=>{setCreate(true);setValue('')}}>创建家庭</button>
        <button aria-pressed={!create} onClick={()=>{setCreate(false);setValue('')}}>加入家庭</button>
      </div>
      <form className="stack" onSubmit={event=>{
        event.preventDefault()
        if (!value.trim()) return
        void (create ? run('/api/household',{name:value.trim()}) : run('/api/join',{code:value.trim()}))
      }}>
        <label>{create?'家庭名称':'邀请码'}<input value={value} required onChange={event=>setValue(event.target.value)} autoCapitalize={create?'sentences':'characters'}/></label>
        <button disabled={busy}>{create?'创建':'加入'}</button>
      </form>
      <button type="button" className="text-button" onClick={()=>void auth?.signOut()}>退出登录</button>
    </section>
  </>
}

function Profile({state,run,busy,invite,email}:{state:HomeState;run:Action;busy:boolean;invite:string;email?:string}) {
  const [coupon,setCoupon] = useState('')
  const [copied,setCopied] = useState(false)
  return <>
    <p className="profile-identity"><strong>{state.profile.name}</strong><br/><span className="muted">{email}</span></p>
    <section className="panel stack">
      <div className="section-head"><h2>家庭邀请</h2><span className="muted">{state.household?.name}</span></div>
      {invite && <div className="inline-form"><output className="invite-code">{invite}</output>
        <button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(invite);setCopied(true)}catch{setCopied(false)}}}>{copied?'已复制':'复制'}</button>
      </div>}
      <button className="secondary" disabled={busy} onClick={()=>{setCopied(false);void run('/api/invite',{})}}>{invite?'生成新邀请码':'生成邀请码'}</button>
    </section>
    <section className="panel stack">
      <div className="section-head"><h2>兑换券</h2><span className="balance">◈ {state.profile.balance} 点</span></div>
      <form className="inline-form" onSubmit={async event=>{
        event.preventDefault()
        if (coupon.trim() && await run('/api/redeem',{code:coupon.trim()})) setCoupon('')
      }}>
        <label>兑换码<input value={coupon} onChange={event=>setCoupon(event.target.value)} required autoCapitalize="characters"/></label>
        <button disabled={busy}>兑换</button>
      </form>
    </section>
    <button className="secondary" onClick={()=>void auth?.signOut()}>退出登录</button>
  </>
}

function Home({session}:{session:Session}) {
  const [state,setState] = useState<HomeState|null>(null)
  const [tab,setTab] = useState<Tab>('living')
  const [menu,setMenu] = useState<MenuPage|null>(null)
  const [invite,setInvite] = useState('')
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const busyRef = useRef(false)
  const revision = useRef(0)
  const token = session.access_token
  const refresh = useCallback(async (background=false, afterMutation=false)=>{
    if (busyRef.current && background && !afterMutation) return
    const current = ++revision.current
    try {
      const updated = await api<HomeState>(token,'/api/state')
      if (current===revision.current) setState({
        ...updated,
        members:updated.members || [],
        rooms:updated.rooms || [],
        templates:updated.templates || [],
        tasks:updated.tasks || [],
        items:updated.items || [],
        placements:updated.placements || {},
      })
    } catch (error) {
      if (current===revision.current && !background) setError(errorText(error))
    }
  },[token])

  useEffect(()=>{
    void refresh()
    const onVisible = ()=>{if(document.visibilityState==='visible') void refresh(true)}
    document.addEventListener('visibilitychange',onVisible)
    const timer = window.setInterval(onVisible,10_000)
    return ()=>{
      revision.current++
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange',onVisible)
    }
  },[refresh])

  const run:Action = async (path,data,method='POST')=>{
    if (busyRef.current) return false
    busyRef.current = true
    ++revision.current
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await api<{inviteCode?:string}|null>(token,path,method,data)
      if (result?.inviteCode) {
        setInvite(result.inviteCode)
        if (path==='/api/household') setMenu('profile')
      }
      await refresh()
      if (path==='/api/redeem') setNotice('兑换成功。')
      return true
    } catch (error) {
      setError(errorText(error))
      await refresh(true,true)
      return false
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }
  function navigate(next:Tab) {
    setTab(next)
    setError('')
    setNotice('')
    window.scrollTo(0,0)
  }
  return <>
    <main className={`app-content ${tab==='living' && state?.household?'home-scene':''}`}>
      {state?.household && <button className="round-button menu-trigger" type="button" aria-label="菜单" onClick={()=>setMenu('menu')}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
      </button>}
      {error && <div className="feedback error" role="alert">{error}<button className="text-button" onClick={()=>setError('')}>关闭</button></div>}
      {notice && <div className="feedback" role="status">{notice}<button className="text-button" onClick={()=>setNotice('')}>关闭</button></div>}
      {!state ? <div className="panel stack">
        <p>{error?'无法加载家庭数据。':'正在加载家庭数据…'}</p>
        {!!error && <button className="secondary" onClick={()=>{setError('');void refresh()}}>重试</button>}
      </div> : !state.household ? <Setup run={run} busy={busy}/> : <>
        {tab==='tasks' && <Tasks state={state} run={run} busy={busy} error={error}/>}
        <TaskRewards state={state} run={run} busy={busy} error={error}/>
        {tab==='library' && <Publish state={state} run={run} busy={busy} error={error}/>}
        {tab==='living' && <>
          <LivingRoom state={state} run={run} busy={busy} error={error}/>
          <QuickTask state={state} run={run} busy={busy} error={error}/>
        </>}
        {menu && <Sheet label="菜单" close={()=>setMenu(null)}>
          {menu==='menu' ? <div className="menu-list">
            <button type="button" className="secondary" onClick={()=>setMenu('profile')}>个人资料</button>
            <button type="button" className="secondary" onClick={()=>setMenu('stats')}>家务记录</button>
          </div> : <>
            <button type="button" className="text-button menu-back" onClick={()=>setMenu('menu')}>← 菜单</button>
            {error && <p className="error" role="alert">{error}</p>}
            {notice && <p role="status">{notice}</p>}
            {menu==='profile' && <Profile state={state} run={run} busy={busy} invite={invite} email={session.user.email}/>}
            {menu==='stats' && <Stats state={state}/>}
          </>}
        </Sheet>}
      </>}
    </main>
    {state?.household && <nav className="nav-shell" aria-label="主要导航"><div className="nav">
      {tabs.map(item=><button type="button" key={item.id} aria-current={tab===item.id?'page':undefined} onClick={()=>navigate(item.id)}>
        <span aria-hidden="true">{item.icon}</span>{item.label}
      </button>)}
    </div></nav>}
  </>
}

function App() {
  const [session,setSession] = useState<Session|null|undefined>(auth?undefined:null)
  useEffect(()=>{
    if (!auth) return
    const {data} = auth.onAuthStateChange((_event,current)=>setSession(current))
    return ()=>data.subscription.unsubscribe()
  },[])
  if (session===undefined) return <main className="welcome"><p role="status">正在加载家务小屋…</p></main>
  return session ? <Home key={session.user.id} session={session}/> : <AuthForm/>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(error=>console.warn('Service worker registration failed',error))
}
