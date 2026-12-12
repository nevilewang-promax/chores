import {useState} from 'react'
import {auth} from './api'
import type {Action, HomeState} from './api'
import {Sheet} from './Sheet'

const sections = [
  {label:'家务记录', path:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 15l3 3 5-5'},
  {label:'家庭管理与邀请', path:'M3 11l9-8 9 8 M5 10v11h14V10 M10 21v-7h4v7'},
  {label:'兑换券', path:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4z M15 5v3 M15 11v2 M15 16v3'},
  {label:'个人资料', path:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21c0-9 16-9 16 0'},
] as const

type ProfileProps = {
  state: HomeState
  run: Action
  busy: boolean
  invite: string
  email?: string
  showInvite: boolean
  error: string
  notice: string
  dismiss: () => void
}

export function Profile({state,run,busy,invite,email,showInvite,error,notice,dismiss}: ProfileProps) {
  const [section,setSection] = useState<typeof sections[number]['label'] | null>(showInvite ? '家庭管理与邀请' : null)
  const [coupon,setCoupon] = useState('')
  const [copied,setCopied] = useState(false)
  const members = [...state.members].sort((a,b)=>b.minutes-a.minutes)
  const longest = Math.max(1,members[0]?.minutes ?? 0)
  const {name,balance} = state.profile

  function close() {
    if (busy) return
    setSection(null)
    setCopied(false)
    dismiss()
  }

  return <section className="profile" aria-label="我的">
    <header className="profile-header">
      <span className="profile-avatar" aria-hidden="true">{Array.from(name)[0]}</span>
      <div><h1>{name}</h1><p className="muted">{state.household?.name}</p></div>
      <span className="balance">◈ {balance} 金币</span>
    </header>
    <section className="panel stack"><h2>本周家务贡献</h2>
      <ul className="stats">{members.map(member=><li key={member.id}>
        <div><strong>{member.name}</strong><span>{member.minutes} 分钟</span></div>
        <progress aria-label={member.name+'本周家务时间'} value={member.minutes} max={longest}>{member.minutes} 分钟</progress>
      </li>)}</ul>
    </section>
    <div className="profile-links">
      {sections.map(({label,path})=><button key={label} onClick={()=>setSection(label)} aria-haspopup="dialog">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={path}/></svg>
        {label}<span aria-hidden="true">›</span>
      </button>)}
    </div>
    <button className="text-button profile-signout" disabled={busy} onClick={()=>void auth?.signOut()}>退出登录</button>
    {section && <Sheet label={section} close={close}>
      <h2>{section}</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {section==='个人资料' && <div className="stack account-info"><strong>{name}</strong><p>{email}</p></div>}
      {section==='家务记录' && <History state={state}/>}
      {section==='家庭管理与邀请' && <div className="stack account-info">
        <strong>{state.household?.name}</strong>
        <p className="muted">{members.map(member=>member.name).join('、')}</p>
      {invite && <div className="inline-form"><output className="invite-code">{invite}</output>
        <button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(invite);setCopied(true)}catch{setCopied(false)}}}>{copied?'已复制':'复制'}</button>
      </div>}
      <button className="secondary" disabled={busy} onClick={()=>{setCopied(false);void run('/api/invite',{})}}>{invite?'生成新邀请码':'生成邀请码'}</button>
      </div>}
      {section==='兑换券' && <>
        <p>当前余额 · {balance} 金币</p>
      <form className="inline-form" onSubmit={async event=>{
        event.preventDefault()
        if (coupon.trim() && await run('/api/redeem',{code:coupon.trim()})) setCoupon('')
      }}>
        <label>兑换码<input value={coupon} onChange={event=>setCoupon(event.target.value)} required autoCapitalize="characters"/></label>
        <button disabled={busy}>兑换</button>
      </form>
      </>}
    </Sheet>}
  </section>
}

function History({state}:{state:HomeState}) {
  const completed = state.tasks.filter(task=>task.status==='completed')
  return <>
      {completed.length ? <ul className="rows">{completed.map(task=><li key={task.id}>
        <div><strong>{task.title}</strong><p className="muted">{state.members.find(member=>member.id===task.assigneeId)?.name||'家庭成员'}</p></div><span>{task.minutes ?? 0} 分钟</span>
      </li>)}</ul> : <p className="empty">完成家务后会显示在这里。</p>}
  </>
}
