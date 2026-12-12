import {Fragment,lazy,Suspense,StrictMode,useEffect,useState} from 'react'
import type {ReactNode} from 'react'
import {createRoot} from 'react-dom/client'
import type {Session} from '@supabase/supabase-js'
import {auth} from './api'
import {AuthForm, Setup} from './Account'
import {useHomeState} from './useHomeState'
import {Tasks} from './Tasks'
import {TaskRewards} from './TaskRewards'
import {Publish} from './Publish'
import {Profile} from './Profile'
import {TaskEditor} from './TaskEditor'
import './styles.css'

const LivingRoom = lazy(async () => ({default:(await import('./LivingRoom')).LivingRoom}))

type Tab = 'living'|'tasks'|'library'|'profile'
const tabs: {id:Tab; label:string; icon:ReactNode}[] = [
  {id:'living',label:'小屋',icon:
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 11 12 3l4 3.2V4h3v4.6l3 2.4M4.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V9.5"/>
      <rect x="9.4" y="11.5" width="5.2" height="5.2" rx="1"/>
    </svg>},
  {id:'tasks',label:'任务',icon:
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="3" width="17" height="18" rx="3"/>
      <path d="m7 9 1.3 1.3L11 7.5M14 9h3M7 15l1.3 1.3 2.7-2.8M14 15h3"/>
    </svg>},
  {id:'library',label:'家务库',icon:
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" focusable="false">
      <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round"/>
    </svg>},
  {id:'profile',label:'我的',icon:
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
      <circle cx="12" cy="7.5" r="3.7"/>
      <path d="M4.5 20c0-4 3.2-6 7.5-6s7.5 2 7.5 6"/>
    </svg>},
]

function Home({session}:{session:Session}) {
  const [tab,setTab] = useState<Tab>('living')
  const [quickOpen,setQuickOpen] = useState(false)
  const [showInvite,setShowInvite] = useState(false)
  const {state,invite,notice,setNotice,error,clearError,busy,refresh,run} =
    useHomeState(session.access_token, () => {
      setShowInvite(true)
      setTab('profile')
    })

  function navigate(next:Tab) {
    setShowInvite(false)
    setTab(next)
    clearError()
    setNotice('')
    window.scrollTo(0,0)
  }
  return <>
    <main className={`app-content ${tab==='living' && state?.household?'home-scene':''}`}>
      {error && <div className="feedback error" role="alert">{error}<button className="text-button" onClick={()=>clearError()}>关闭</button></div>}
      {notice && <div className="feedback" role="status">{notice}<button className="text-button" onClick={()=>setNotice('')}>关闭</button></div>}
      {!state ? <div className="panel stack">
        <p>{error?'无法加载家庭数据。':'正在加载家庭数据…'}</p>
        {!!error && <button className="secondary" onClick={()=>{clearError();void refresh()}}>重试</button>}
      </div> : !state.household ? <Setup run={run} busy={busy}/> : <>
        {tab==='tasks' && <Tasks state={state} run={run} busy={busy} error={error}/>}
        <TaskRewards state={state} run={run} busy={busy} error={error}/>
        {tab==='library' && <Publish state={state} run={run} busy={busy} error={error}/>}
        {tab==='living' && <Suspense fallback={<p role="status">正在打开小屋…</p>}>
          <LivingRoom state={state} run={run} busy={busy} error={error}/>
        </Suspense>}
        {quickOpen && <TaskEditor state={state} run={run} busy={busy} error={error}
          mode={{kind:'quick'}} close={()=>setQuickOpen(false)}/>}
        {tab==='profile' && <Profile state={state} run={run} busy={busy} invite={invite}
          email={session.user.email} showInvite={showInvite} error={error} notice={notice}
          dismiss={()=>{clearError();setNotice('');setShowInvite(false)}}/>}
      </>}
    </main>
    {state?.household && <nav className="nav-shell" aria-label="主要导航"><div className="nav">
      {tabs.map(item=><Fragment key={item.id}>
        {item.id==='library' && <button className="quick-task-trigger" type="button" aria-label="快速发布家务"
          aria-haspopup="dialog" title="快速发布家务" disabled={busy} onClick={()=>{clearError();setQuickOpen(true)}}>
          <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14M12 5v14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
        </button>}
        <button className="nav-tab" type="button" aria-current={tab===item.id?'page':undefined} onClick={()=>navigate(item.id)}>
          <span aria-hidden="true">{item.icon}</span>{item.label}
        </button>
      </Fragment>)}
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
