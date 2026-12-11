import {useState} from 'react'
import type {FormEvent} from 'react'
import type {Action, HomeState, Template} from './api'
import {Sheet} from './Sheet'
import './room-tasks.css'

export type RoomTaskProps = {state:HomeState; run:Action; busy:boolean; error:string}
export type EditableTemplate = Template & {description?:string; icon?:string}
export type TaskEdit =
  | {kind:'quick'}
  | {kind:'create'; roomId:string}
  | {kind:'edit'|'publish'; template:EditableTemplate}

const taskIcons = [
  {id:'spark',symbol:'✧',label:'日常'},
  {id:'broom',symbol:'🧹',label:'扫除'},
  {id:'dish',symbol:'🍽️',label:'餐具'},
  {id:'laundry',symbol:'👕',label:'洗衣'},
  {id:'plant',symbol:'🌿',label:'绿植'},
  {id:'trash',symbol:'🗑️',label:'清理'},
  {id:'bed',symbol:'🛏️',label:'床铺'},
  {id:'window',symbol:'🪟',label:'门窗'},
]

export function TaskIcon({icon}:{icon?:string}) {
  const match = taskIcons.find(option=>option.id===icon)
  return <span className="room-task-icon" aria-hidden="true">{match?.symbol ?? taskIcons[0].symbol}</span>
}

const editorTitle:Record<TaskEdit['kind'],string> = {
  quick:'快速发布家务',
  create:'新建模板',
  edit:'编辑模板',
  publish:'发布家务',
}

export function TaskEditor({state,run,busy,error,mode,close}:RoomTaskProps & {mode:TaskEdit;close:()=>void}) {
  const template = 'template' in mode ? mode.template : null
  const isPublishing = mode.kind==='publish' || mode.kind==='quick'
  const [title,setTitle] = useState(template?.title ?? '')
  const [description,setDescription] = useState(template?.description ?? '')
  const [estimate,setEstimate] = useState(template?.estimate ?? 15)
  const [icon,setIcon] = useState(template?.icon || 'spark')
  const [roomId,setRoomId] = useState(template?.roomId ?? ('roomId' in mode ? mode.roomId : ''))
  const [saveAsTemplate,setSaveAsTemplate] = useState(false)

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    const details = {title:title.trim(),description:description.trim(),estimate,icon}
    const saved = isPublishing
      ? await run('/api/tasks',{tasks:[{
        ...details,
        roomId:roomId || undefined,
        templateId:mode.kind==='publish' ? mode.template.id : undefined,
        saveAsTemplate:mode.kind==='quick' && Boolean(roomId) && saveAsTemplate,
      }]})
      : await run(mode.kind==='edit' ? '/api/templates/'+mode.template.id : '/api/templates',
        {...details,roomId}, mode.kind==='edit' ? 'PATCH' : 'POST')
    if (saved) close()
  }

  return <Sheet label={editorTitle[mode.kind]} close={()=>{if(!busy) close()}}>
    <form className="room-task-editor" onSubmit={submit}>
      {mode.kind==='publish'
        ? <p className="room-task-editor-name"><TaskIcon icon={icon}/><strong>{title}</strong></p>
        : <label>家务名称<input autoFocus required maxLength={120} value={title} placeholder="例如 给植物浇水" onChange={event=>setTitle(event.target.value)}/></label>}
      <label>描述<textarea value={description} maxLength={1000} rows={2} placeholder="可选" onChange={event=>setDescription(event.target.value)}/></label>
      <label className="duration-slider">
        <span>预计耗时 <output>{estimate} 分钟</output></span>
        <input aria-label="预计耗时（分钟）" type="range" min="1" max={Math.max(120,template?.estimate ?? 0)} step="1" value={estimate}
          onChange={event=>setEstimate(Number(event.target.value))}/>
      </label>
      {mode.kind!=='publish' && <fieldset className="room-icon-options">
        <legend>图标</legend>
        <div className="room-icon-grid">
          {taskIcons.map(option=><button type="button" key={option.id} aria-label={option.label} title={option.label}
            aria-pressed={icon===option.id} onClick={()=>setIcon(option.id)}><TaskIcon icon={option.id}/></button>)}
        </div>
      </fieldset>}
      {mode.kind==='quick' && <>
        <label>房间<select value={roomId} onChange={event=>{
          setRoomId(event.target.value)
          if (!event.target.value) setSaveAsTemplate(false)
        }}>
          <option value="">不指定房间</option>
          {state.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
        </select></label>
        <label className="room-editor-checkbox">
          <input type="checkbox" checked={saveAsTemplate} disabled={!roomId} onChange={event=>setSaveAsTemplate(event.target.checked)}/>
          <span>同时保存为模板</span>
        </label>
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy || !title.trim()}>{isPublishing ? '发布任务' : '保存模板'}</button>
    </form>
  </Sheet>
}

export function QuickTask(props:RoomTaskProps) {
  const [open,setOpen] = useState(false)
  return <>
    <button className="quick-task-trigger" type="button" aria-label="快速发布家务" title="快速发布家务" onClick={()=>setOpen(true)} disabled={props.busy}>
      <span aria-hidden="true">＋</span>
    </button>
    {open && <TaskEditor {...props} mode={{kind:'quick'}} close={()=>setOpen(false)}/>}
  </>
}
