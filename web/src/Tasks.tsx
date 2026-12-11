import {useEffect, useRef, useState} from 'react'
import type {FormEvent, PointerEvent} from 'react'
import type {Action, HomeState, Task} from './api'

function Swipe({task, skip, claim, busy}:{task:Task;skip:()=>void;claim:()=>void;busy:boolean}) {
  const start = useRef<{x:number;y:number}|null>(null)
  const [offset,setOffset] = useState(0)
  function down(event:PointerEvent<HTMLDivElement>) {
    if (busy || !event.isPrimary || event.button !== 0) return
    start.current = {x:event.clientX,y:event.clientY}
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event:PointerEvent<HTMLDivElement>) {
    if (start.current) setOffset(Math.max(-120,Math.min(120,event.clientX-start.current.x)))
  }
  function end(event:PointerEvent<HTMLDivElement>) {
    const point = start.current
    start.current = null
    setOffset(0)
    if (!point) return
    const distance = event.clientX-point.x
    if (Math.abs(distance)<65 || Math.abs(event.clientY-point.y)>Math.abs(distance)) return
    if (distance>0) claim()
    else skip()
  }
  return <div className="cardshell">
    <div className="swipe-card" style={{transform:`translateX(${offset}px) rotate(${offset/24}deg)`}} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{start.current=null;setOffset(0)}}>
      <div className="card-spark" aria-hidden="true">✦</div>
      <p className="eyebrow">{offset>40 ? '认领' : offset<-40 ? '跳过' : '等待认领'}</p>
      <h2>{task.title}</h2>
      <p className="muted">{task.estimate} 分钟 · {task.dueDate.slice(0,10)}</p>
    </div>
  </div>
}

export function Tasks({state,run,busy,error}:{state:HomeState;run:Action;busy:boolean;error:string}) {
  const [skipped,setSkipped] = useState<string[]>([])
  const [completion,setCompletion] = useState<{id:string; minutes:string}|null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    if (completion && !dialog.current?.open) dialog.current?.showModal()
    if (!completion && dialog.current?.open) dialog.current.close()
  },[completion])
  const openTasks = state.tasks.filter(task=>task.status==='open')
  const task = openTasks.find(task=>!skipped.includes(task.id))
  const mine = state.tasks.filter(task=>task.status==='claimed' && task.assigneeId===state.profile.id)
  async function finish(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (completion && await run('/api/tasks/'+completion.id+'/complete',{minutes:Number(completion.minutes)})) setCompletion(null)
  }
  return <>
    <header className="page-head"><p className="eyebrow">{state.household?.name}</p><h1>家务</h1></header>
    <section aria-label="待认领任务">
      <div className="section-head"><h2>待认领</h2><span className="muted">{openTasks.length} 件</span></div>
      {task ? <>
        <Swipe key={task.id} task={task} busy={busy} skip={()=>setSkipped([...skipped,task.id])} claim={()=>void run('/api/tasks/'+task.id+'/claim',{})}/>
        <div className="split actions">
          <button type="button" className="secondary" disabled={busy} onClick={()=>setSkipped([...skipped,task.id])}>← 跳过</button>
          <button type="button" disabled={busy} onClick={()=>void run('/api/tasks/'+task.id+'/claim',{})}>认领 →</button>
        </div>
      </> : <div className="empty">
        <p>{openTasks.length ? '已经看过所有待认领家务。' : '目前没有待认领家务。'}</p>
        {!!openTasks.length && <button className="secondary" onClick={()=>setSkipped([])}>重新查看</button>}
      </div>}
    </section>
    <section>
      <div className="section-head"><h2>我的任务</h2><span className="muted">{mine.length} 件</span></div>
      {mine.length ? <ul className="rows">{mine.map(item=><li key={item.id}>
        <div><strong>{item.title}</strong><p className="muted">{item.dueDate.slice(0,10)} · 预计 {item.estimate} 分钟</p></div>
        <div className="row-actions">
          <button className="text-button" disabled={busy} onClick={()=>void run('/api/tasks/'+item.id+'/release',{})}>放回</button>
          <button disabled={busy} onClick={()=>setCompletion({id:item.id,minutes:String(item.estimate)})}>完成</button>
        </div>
      </li>)}</ul> : <div className="empty">认领家务后会显示在这里。</div>}
    </section>
    <dialog ref={dialog} aria-labelledby="completion-title" onClose={()=>setCompletion(null)}>
      {completion && <form className="stack" onSubmit={finish}>
        <h2 id="completion-title">完成家务</h2>
        <label>实际耗时（分钟）<input autoFocus type="number" inputMode="numeric" min="1" max="1440" step="1" value={completion.minutes} onChange={event=>setCompletion({...completion,minutes:event.target.value})} required/></label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="split"><button type="button" className="secondary" onClick={()=>setCompletion(null)}>取消</button><button disabled={busy}>记录完成</button></div>
      </form>}
    </dialog>
  </>
}
