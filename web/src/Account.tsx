import {useState} from 'react'
import type {FormEvent} from 'react'
import {auth,errorText} from './api'
import type {Action} from './api'
import {Scene} from './Scene'

export function AuthForm() {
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

export function Setup({run,busy}:{run:Action;busy:boolean}) {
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
