import {useState} from 'react'
import {auth} from './api'
import type {Action, HomeState, Task} from './api'
import {TaskEditor} from './TaskEditor'
import {TaskIcon} from './TaskIcon'
import {Sheet} from './Sheet'

const sections = [
  {label:'我发布的任务',path:'M3 11 21 3l-8 18-2-8-8-2Z M11 13 21 3'},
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
      {section==='我发布的任务' && <PublishedTasks {...{state,run,busy,error,dismiss}}/>}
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

function PublishedTasks({state,run,busy,error,dismiss}:Pick<ProfileProps,'state'|'run'|'busy'|'error'|'dismiss'>) {
  const [editing,setEditing] = useState<Task|null>(null)
  const [deleteId,setDeleteId] = useState<string|null>(null)
  const published = state.tasks.filter(task=>task.creatorId===state.profile.id && !task.automaticallyPublished)
    .sort((a,b)=>Number(a.status==='completed')-Number(b.status==='completed') || b.dueDate.localeCompare(a.dueDate))
  const removing = published.find(task=>task.id===deleteId)
  const assignee = state.members.find(member=>member.id===removing?.assigneeId)
  function closeDelete() {
    setDeleteId(null)
    dismiss()
  }
  if (!published.length) return <p className="empty">手动发布的家务会显示在这里。</p>
  return <>
    <ul className="rows published-tasks">{published.map(task=>{
      const completed = task.status==='completed'
      const member = state.members.find(item=>item.id===task.assigneeId)?.name
      const status = completed ? '已完成' : task.status==='claimed' ? '已认领' : '待认领'
      return <li key={task.id}>
        <TaskIcon icon={task.icon} background={task.background}/>
        <div>
          <strong>{task.urgent && '紧急 · '}{task.title}</strong>
          <p className="muted">{[status,member,task.dueDate,(task.minutes ?? task.estimate)+' 分钟'].filter(Boolean).join(' · ')}</p>
        </div>
        {!completed && <button className="secondary" disabled={busy} aria-label={'编辑任务 '+task.title}
          onClick={()=>setEditing(task)}>编辑</button>}
        {!completed && <button className="remove-task" disabled={busy} aria-label={'删除任务 '+task.title}
          onClick={()=>setDeleteId(task.id)}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 6h18M9 6V3h6v3M5 6l1 13a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-13M10 10v7m4-7v7"/>
          </svg>
        </button>}
      </li>
    })}</ul>
    {editing && <TaskEditor {...{state,run,busy,error}} mode={{kind:'published',task:editing}}
      close={()=>{setEditing(null);dismiss()}}/>}
    {removing && <Sheet label="删除任务" close={()=>{if(!busy) closeDelete()}}>
      <h2>删除「{removing.title}」？</h2>
      {removing.status==='completed' ? <p>任务已完成，记录已保留。</p> : <>
        <p>{removing.assigneeId
          ? (assignee?.name ?? '家庭成员')+' 已认领，删除后会从对方的任务列表中移除。'
          : '删除后，家人将无法再认领这项任务。'}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="editor-actions">
          <button className="secondary" disabled={busy} onClick={closeDelete}>取消</button>
          <button className="delete-templates" disabled={busy} onClick={async()=>{
            if (await run('/api/tasks/'+removing.id+'/delete',{assigneeId:removing.assigneeId})) closeDelete()
          }}>确认删除</button>
        </div>
      </>}
    </Sheet>}
  </>
}

function History({state}:{state:HomeState}) {
  const completed = state.tasks.filter(task=>task.status==='completed')
  return <>
      {completed.length ? <ul className="rows">{completed.map(task=><li key={task.id}>
        <div><strong>{task.title}</strong><p className="muted">{state.members.find(member=>member.id===task.assigneeId)?.name||'家庭成员'}</p></div><span>{task.minutes ?? 0} 分钟</span>
      </li>)}</ul> : <p className="empty">完成家务后会显示在这里。</p>}
  </>
}
