import {useState} from 'react'
import type {Action,HomeState} from './api'
import {Sheet} from './Sheet'
import {zones,zoneNames,zoneTasks,dirtLevel,type Zone} from './studio/zones'

type Props={
  state:HomeState;run:Action;busy:boolean;error:string
  zone:Zone|'all';setZone:(zone:Zone|'all'|null)=>void
}
const labels=['干净','轻微','明显','严重']
export function ZoneSheet({state,run,busy,error,zone,setZone}:Props) {
  const groups=zoneTasks(state)
  const [editing,setEditing]=useState('')
  const close=()=>setZone(null)
  const now=Date.now()
  if(zone==='all') return <Sheet label="区域任务" close={close}>
    <h2>区域任务</h2>
    <div className="zone-list">{zones.map(z=>{
      const level=dirtLevel(groups[z],now)
      return <button key={z} onClick={()=>setZone(z)}>
        <strong>{zoneNames[z]}</strong><span data-level={level}>{labels[level]}</span>
        {groups[z].length} 项 ›
      </button>
    })}</div>
  </Sheet>
  const tasks=groups[zone].sort((a,b)=>Number(b.urgent)-Number(a.urgent))
  const level=dirtLevel(tasks,now)
  return <Sheet label={zoneNames[zone]+'任务'} close={close}>
    <h2>{zoneNames[zone]}</h2>
    <p className="muted">{level?labels[level]+'脏污 · '+tasks.length+' 项未完成':'这里很干净，暂无待办家务。'}</p>
    {error && <p role="alert" className="error">{error}</p>}
    <ul className="zone-tasks">{tasks.map(task=>{
      const mine=task.assigneeId===state.profile.id
      const path='/api/tasks/'+task.id
      const room=state.rooms.find(r=>r.id===task.roomId)
      const owner=state.members.find(m=>m.id===task.assigneeId)
      return <li key={task.id}>
        <div><strong>{task.urgent && '紧急 · '}{task.title}</strong>
          <div className="muted">{room?.name??'未分房间'} · 预计 {task.estimate} 分钟</div>
          {task.description && <p>{task.description}</p>}
        </div>
        {task.status==='open'?
          <button disabled={busy} onClick={()=>void run(path+'/claim',{})}>认领</button>:
          !mine?<span>{owner?.name??'家人'}已认领</span>:
          editing!==task.id?<button disabled={busy} onClick={()=>setEditing(task.id)}>完成</button>:
          <form onSubmit={async e=>{
            e.preventDefault()
            const minutes=Number(new FormData(e.currentTarget).get('minutes'))
            if(await run(path+'/complete',{minutes})) close()
          }}>
            <label>实际耗时（分钟）<input autoFocus required type="number" inputMode="numeric" name="minutes"
              min={1} max={Math.min(1440,task.estimate*2)} defaultValue={task.estimate}/></label>
            <div className="split"><button type="button" className="secondary" disabled={busy} onClick={()=>setEditing('')}>取消</button>
              <button disabled={busy}>记录完成</button></div>
          </form>}
      </li>
    })}</ul>
    <button className="secondary" onClick={()=>{setEditing('');setZone('all')}}>查看所有区域</button>
  </Sheet>
}
