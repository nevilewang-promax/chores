import {useEffect, useRef, useState} from 'react'
import type {FormEvent, PointerEvent, ReactNode} from 'react'
import type {Action, HomeState, Task} from './api'
import {TaskIcon} from './TaskEditor'

type SwipeAction = {label:string;run:()=>void}

function Swipe({left,right,busy,compact=false,children}:{left:SwipeAction;right:SwipeAction;busy:boolean;compact?:boolean;children:ReactNode}) {
  const swipeThreshold = 65
  const start = useRef<{x:number;y:number}|null>(null)
  const [offset,setOffset] = useState(0)
  const progress = Math.min(Math.abs(offset)/swipeThreshold,1)
  function down(event:PointerEvent<HTMLDivElement>) {
    if (busy || !event.isPrimary || event.button !== 0) return
    start.current = {x:event.clientX,y:event.clientY}
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event:PointerEvent<HTMLDivElement>) {
    if (start.current) setOffset(Math.max(-120,Math.min(120,event.clientX-start.current.x)))
  }
  function reset() {
    start.current = null
    setOffset(0)
  }
  function end(event:PointerEvent<HTMLDivElement>) {
    const point = start.current
    reset()
    if (!point) return
    const distance = event.clientX-point.x
    if (busy || Math.abs(distance)<swipeThreshold || Math.abs(event.clientY-point.y)>Math.abs(distance)) return
    (distance>0 ? right : left).run()
  }
  return <div className={compact ? 'swipe-row' : 'swipe-card'} tabIndex={0} aria-label={`左滑或按左方向键${left.label}，右滑或按右方向键${right.label}`}
    style={{transform:`translateX(${offset}px) rotate(${compact ? 0 : offset/24}deg)`}}
    onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={reset} onLostPointerCapture={reset}
    onKeyDown={event=>{
      if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return
      event.preventDefault()
      if (!busy && !event.repeat) (event.key==='ArrowLeft' ? left : right).run()
    }}>
      <div className={compact ? 'swipe-row-content' : 'swipe-content'} style={{opacity:1-progress,filter:`blur(${progress*6}px)`}}>
        {children}
      </div>
      <div className="swipe-feedback" data-direction={offset<0 ? 'left' : 'right'} aria-hidden="true" style={{opacity:progress}}>
        {offset<0 ? `← ${left.label}` : `${right.label} →`}
      </div>
  </div>
}

function useIdleSwipeHint() {
  const [idle,setIdle] = useState(false)
  useEffect(()=>{
    let timer:number
    function resetIdle() {
      window.clearTimeout(timer)
      setIdle(false)
      if (!document.hidden) timer = window.setTimeout(()=>setIdle(true),10000)
    }
    const events = ['pointerdown','pointermove','pointerup','keydown','focusin','scroll','visibilitychange']
    for (const event of events) document.addEventListener(event,resetIdle,true)
    resetIdle()
    return ()=>{
      window.clearTimeout(timer)
      for (const event of events) document.removeEventListener(event,resetIdle,true)
    }
  },[])
  return idle
}

function ClaimCard({task,roomName,publisher,skip,claim,busy,idle}:{task:Task;roomName?:string;publisher?:string;skip:()=>void;claim:()=>void;busy:boolean;idle:boolean}) {
  return <div className="cardshell">
    <Swipe left={{label:'跳过',run:skip}} right={{label:'认领',run:claim}} busy={busy}>
      <div className="swipe-summary">
        <div className="swipe-icon"><TaskIcon icon={task.icon} background={task.background}/></div>
        <div className="swipe-details">
          <h2>{task.title}</h2>
          <p className="swipe-meta">
            {roomName && <span>{roomName}</span>}
            <span>约 {task.estimate} 分钟</span>
          </p>
          {publisher && <p className="swipe-publisher">发布人 · {publisher}</p>}
          {task.description && <p className="task-description">{task.description}</p>}
        </div>
      </div>
      <div className="swipe-directions" data-visible={idle} aria-hidden="true"><span>← 左滑跳过</span><span>右滑认领 →</span></div>
    </Swipe>
  </div>
}

export function Tasks({state,run,busy,error}:{state:HomeState;run:Action;busy:boolean;error:string}) {
  const [skipped,setSkipped] = useState<string[]>([])
  const [completion,setCompletion] = useState<{id:string; minutes:string;maxMinutes:number}|null>(null)
  const showSwipeHints = useIdleSwipeHint() && !busy && !completion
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
    <section aria-labelledby="claim-tasks-title">
      <h2 className="task-section-title" id="claim-tasks-title">认领任务</h2>
      {task ? (
        <ClaimCard key={task.id} task={task} roomName={state.rooms.find(room=>room.id===task.roomId)?.name} publisher={state.members.find(member=>member.id===task.creatorId)?.name} busy={busy} idle={showSwipeHints} skip={()=>setSkipped([...skipped,task.id])} claim={()=>void run('/api/tasks/'+task.id+'/claim',{})}/>
      ) : <div className="empty">
        <p>{openTasks.length ? '已经看过所有待认领家务。' : '目前没有待认领家务。'}</p>
        {!!openTasks.length && <button className="secondary" onClick={()=>setSkipped([])}>重新查看</button>}
      </div>}
    </section>
    <section aria-labelledby="claimed-tasks-title">
      <h2 className="task-section-title" id="claimed-tasks-title">我的任务</h2>
      {mine.length ? <ul className="rows claimed-tasks">{mine.map(item=>{
        const roomName = state.rooms.find(room=>room.id===item.roomId)?.name
        return <li key={item.id}>
        <Swipe compact busy={busy}
          left={{label:'放回',run:()=>void run('/api/tasks/'+item.id+'/release',{})}}
          right={{label:'完成',run:()=>setCompletion({id:item.id,minutes:String(item.estimate),maxMinutes:Math.min(item.estimate*2,1440)})}}>
          <TaskIcon icon={item.icon} background={item.background}/>
          <div className="claimed-task-details">
            <h3>{item.title}</h3>
            {roomName && <p className="claimed-task-room">{roomName}</p>}
            {item.description && <p className="task-description">{item.description}</p>}
          </div>
          <p className="claimed-task-estimate"><span>预计耗时</span><strong>{item.estimate} 分钟</strong></p>
        </Swipe>
      </li>})}</ul> : <div className="empty">认领家务后会显示在这里。</div>}
      {!!mine.length && showSwipeHints && <aside className="claimed-swipe-guide" aria-label="已领任务手势教学">
        <strong>滑动已领任务</strong>
        <p><span>← 左滑放回待认领列表</span><span>右滑填写耗时并完成 →</span></p>
      </aside>}
    </section>
    <dialog ref={dialog} aria-label="完成家务" onClose={()=>setCompletion(null)}>
      {completion && <form className="stack" onSubmit={finish}>
        <label>实际耗时（分钟）<input autoFocus type="number" inputMode="numeric" min="1" max={completion.maxMinutes} step="1" value={completion.minutes} onChange={event=>setCompletion({...completion,minutes:event.target.value})} required aria-describedby="actual-minutes-limit"/></label>
        <p className="muted" id="actual-minutes-limit">最多可填写 {completion.maxMinutes} 分钟。</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="split"><button type="button" className="secondary" onClick={()=>setCompletion(null)}>取消</button><button disabled={busy}>记录完成</button></div>
      </form>}
    </dialog>
  </>
}
