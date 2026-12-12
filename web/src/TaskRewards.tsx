import {useEffect,useRef} from 'react'
import type {Action,HomeState} from './api'
import {TaskIcon} from './TaskIcon'

export function TaskRewards({state,run,busy,error}:{state:HomeState;run:Action;busy:boolean;error:string}) {
  const ref = useRef<HTMLDialogElement>(null)
  const reward = state.rewards?.[0]
  const task = state.tasks.find(item=>item.id===reward?.taskId)
  const rewardKey = task && reward ? `${reward.taskId}:${reward.kind}` : null

  useEffect(()=>{
    const dialog = ref.current
    if (!dialog) return
    if (!rewardKey) {
      dialog.close()
      return
    }
    function show() {
      if (!dialog || dialog.open || busy || document.hidden || document.querySelector('dialog[open]')) return
      dialog.showModal()
    }
    const observer = new MutationObserver(show)
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']})
    document.addEventListener('visibilitychange',show)
    show()
    return ()=>{
      observer.disconnect()
      document.removeEventListener('visibilitychange',show)
    }
  },[rewardKey,busy])

  const room = state.rooms.find(item=>item.id===task?.roomId)?.name
  const publisher = state.members.find(member=>member.id===task?.creatorId)?.name
  const assignee = state.members.find(member=>member.id===task?.assigneeId)?.name
  function acknowledge() {
    if (reward) void run('/api/rewards/seen',{taskId:reward.taskId,kind:reward.kind})
  }

  return <dialog ref={ref} className="reward-dialog" aria-labelledby="reward-heading" onCancel={event=>{event.preventDefault();acknowledge()}}>
    {task && reward && <>
      <div className="reward-fireworks" aria-hidden="true" key={rewardKey}>
        {Array.from({length:3},(_,burst)=><div className={`reward-burst burst-${burst}`} key={burst}>
          {Array.from({length:10},(_,ray)=><i key={ray} style={{transform:`rotate(${ray*36}deg)`}}/>)}
        </div>)}
      </div>
      <div className="reward-content">
        <TaskIcon icon={task.icon} background={task.background}/>
        <h2 id="reward-heading">{reward.kind==='task' ? '家务完成' : '发布奖励'}</h2>
        <p className="reward-task-title">{task.title}</p>
        {task.description && <p className="task-description">{task.description}</p>}
        <dl className="reward-details">
          {room && <div><dt>房间</dt><dd>{room}</dd></div>}
          {task.automaticallyPublished
            ? <div><dt>发布方式</dt><dd>系统自动发布</dd></div>
            : publisher && <div><dt>发布人</dt><dd>{publisher}</dd></div>}
          {assignee && <div><dt>完成人</dt><dd>{assignee}</dd></div>}
          <div><dt>预计耗时</dt><dd>{task.estimate} 分钟</dd></div>
          <div><dt>实际耗时</dt><dd>{task.minutes} 分钟</dd></div>
        </dl>
        <p className="reward-coins"><span aria-hidden="true">◈</span> +{reward.coins} 金币</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="button" disabled={busy} onClick={acknowledge}>知道了</button>
      </div>
    </>}
  </dialog>
}
