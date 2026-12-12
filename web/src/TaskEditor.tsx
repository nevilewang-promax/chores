import {useRef,useState} from 'react'
import type {FormEvent,PointerEvent} from 'react'
import type {Action, ChoreBackground, HomeState, Task, Template} from './api'
import {today} from './api'
import {TaskIcon,taskIcons,backgrounds} from './TaskIcon'
import {Sheet} from './Sheet'
import {ChorePresets} from './ChorePresets'
import './room-tasks.css'
import './room-task-editor.css'

export type RoomTaskProps = {state:HomeState; run:Action; busy:boolean; error:string}
export type EditableTemplate = Template & {description?:string; icon?:string}
export type TaskEdit =
  | {kind:'published';task:Task}
  | {kind:'quick'}
  | {kind:'create'; roomId:string}
  | {kind:'edit'|'publish'; template:EditableTemplate}

export const weekdays = ['一','二','三','四','五','六','日'] as const
const allWeekdays = weekdays.map((_,index)=>index+1)
const descriptionLimit = 200

export function selectedWeekdays(template:Template|null) {
  if (template?.recurrence==='daily') return allWeekdays
  if (template?.recurrence!=='weekly') return []
  return template.recurrenceWeekdays ?? (template.recurrenceWeekday ? [template.recurrenceWeekday] : [])
}

function formatDuration(minutes:number) {
  return [Math.floor(minutes/60),minutes%60].map(value=>String(value).padStart(2,'0')).join(':')
}

function Duration({value,max,onChange}:{value:number;max:number;onChange:(minutes:number)=>void}) {
  const slider = useRef<HTMLInputElement>(null)
  const drag = useRef<{
    id:number
    x:number
    y:number
    minutes:number
    pixelsPerMinute:number
    horizontal:boolean
  }|null>(null)

  function startDrag(event:PointerEvent<HTMLButtonElement>) {
    const track = slider.current
    if (!track || !event.isPrimary || event.button!==0) return
    const thumb = parseFloat(getComputedStyle(track).getPropertyValue('--thumb-size'))
    const travel = track.getBoundingClientRect().width - thumb
    drag.current = {
      id:event.pointerId,x:event.clientX,y:event.clientY,minutes:value,
      pixelsPerMinute:Math.max(1,travel)/(max-1),horizontal:false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveDrag(event:PointerEvent<HTMLButtonElement>) {
    const start = drag.current
    if (!start || start.id!==event.pointerId) return
    const dx = event.clientX-start.x
    if (!start.horizontal) {
      const dy = event.clientY-start.y
      if (Math.hypot(dx,dy)<3) return
      if (Math.abs(dx)<=Math.abs(dy)) {
        drag.current = null
        return
      }
      start.horizontal = true
    }
    const minutes = start.minutes + dx/start.pixelsPerMinute
    const next = Math.min(max,Math.max(1,Math.round(minutes)))
    // Reversing at an endpoint should move immediately, even after overshooting.
    if (minutes<1 || minutes>max) {
      start.x = event.clientX
      start.minutes = next
    }
    if (next!==value) onChange(next)
  }

  return <div className="room-duration">
    <button type="button" className="room-duration-value" aria-label={`预计耗时 ${value} 分钟，调整时间`}
      onClick={()=>slider.current?.focus({preventScroll:true})}
      onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={moveDrag}
      onLostPointerCapture={()=>{drag.current=null}}>
      {formatDuration(value)}
    </button>
    <div className="room-duration-track">
      <input ref={slider} aria-label="预计耗时（分钟）" type="range" min="1" max={max} step="1" value={value}
        onChange={event=>onChange(Number(event.target.value))}/>
      <div className="room-duration-ticks" aria-hidden="true">
        <span>00:01</span><span>{formatDuration(Math.round(max/2))}</span><span>{formatDuration(max)}</span>
      </div>
    </div>
  </div>
}

const editorTitle:Record<TaskEdit['kind'],string> = {
  published:'编辑任务',
  quick:'快速发布家务',
  create:'新建模板',
  edit:'编辑模板',
  publish:'发布家务',
}

export function TaskEditor({state,run,busy,error,mode,close}:RoomTaskProps & {mode:TaskEdit;close:()=>void}) {
  const template = 'template' in mode ? mode.template : null
  const isPublishing = mode.kind==='publish' || mode.kind==='quick'
  const editingTask = mode.kind==='published'
  const source = editingTask ? mode.task : template
  const [title,setTitle] = useState(source?.title ?? '')
  const [description,setDescription] = useState(source?.description ?? '')
  const [estimate,setEstimate] = useState(source?.estimate ?? 15)
  const [icon,setIcon] = useState(source?.icon || 'spark')
  const [background,setBackground] = useState<ChoreBackground>(source?.background ?? 'default')
  const [choosingIcon,setChoosingIcon] = useState(false)
  const [roomId,setRoomId] = useState(source?.roomId ?? ('roomId' in mode ? mode.roomId : ''))
  const [saveAsTemplate,setSaveAsTemplate] = useState(false)
  const [urgent,setUrgent] = useState(editingTask && mode.task.urgent)
  const [days,setDays] = useState(()=>selectedWeekdays(template))
  const recurrence = days.length === 7 ? 'daily' : days.length ? 'weekly' : 'none'
  const scheduleChanged = days.join(',') !== selectedWeekdays(template).join(',')
  const descriptionLength = Array.from(description).length
  const descriptionTooLong = descriptionLength > descriptionLimit

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim() || descriptionTooLong) return
    const details = {title:title.trim(),description:description.trim(),estimate,icon,background}
    if (editingTask) {
      if (await run('/api/tasks/'+mode.task.id,{...details,roomId,urgent},'PATCH')) close()
      return
    }
    const saved = isPublishing
      ? await run('/api/tasks',{tasks:[{
        ...details,
        dueDate:today(),
        urgent,
        roomId:roomId || undefined,
        templateId:mode.kind==='publish' ? mode.template.id : undefined,
        saveAsTemplate:mode.kind==='quick' && Boolean(roomId) && saveAsTemplate,
      }]})
      : await run(mode.kind==='edit' ? '/api/templates/'+mode.template.id : '/api/templates',
        {
          ...details,roomId,recurrence:scheduleChanged ? recurrence : undefined,
          recurrenceWeekdays:scheduleChanged && recurrence==='weekly' ? days : undefined,
          recurrenceTimezone:!scheduleChanged || recurrence==='none' ? undefined :
            template?.recurrenceTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        }, mode.kind==='edit' ? 'PATCH' : 'POST')
    if (saved) close()
  }

  return <Sheet label={editorTitle[mode.kind]} close={()=>{if(!busy) close()}}>
    <form className="room-task-editor" onSubmit={submit}>
      <div className="room-task-editor-name">
        <button type="button" className="room-icon-trigger" data-chore-background={background} aria-haspopup="dialog"
          aria-label={'更换图标和背景色，当前图标为'+(taskIcons.find(option=>option.id===icon)?.label ?? taskIcons[0].label)}
          onClick={()=>setChoosingIcon(true)}><TaskIcon icon={icon}/></button>
        {mode.kind==='publish'
          ? <strong>{title}</strong>
          : <input className="room-editor-title" aria-label="家务名称" required maxLength={120} value={title}
            placeholder="输入家务名称" onChange={event=>setTitle(event.target.value)}/>}
      </div>
      <div className="room-description">
        <div className="room-description-size" aria-hidden="true">{description+'\u200b'}</div>
        <textarea className="room-editor-description" aria-label="描述" aria-invalid={descriptionTooLong}
          aria-describedby={descriptionTooLong ? 'room-description-error' : undefined} value={description} rows={1}
          placeholder="添加描述（可选）" onChange={event=>{
            const characters = Array.from(event.target.value)
            if (descriptionTooLong) {
              if (characters.length <= descriptionLength) setDescription(event.target.value)
              return
            }
            setDescription(characters.slice(0,descriptionLimit).join(''))
          }}/>
      </div>
      {descriptionTooLong && <p className="error" id="room-description-error">请将描述缩短到 200 个字符以内。</p>}
      <Duration value={estimate} max={Math.max(120,source?.estimate ?? 0)} onChange={setEstimate}/>
      {!isPublishing && !editingTask && <fieldset className="room-recurrence">
        <legend>定期家务</legend>
        <div className="room-weekdays">
          {allWeekdays.map(day=><button type="button" key={day} aria-label={'每周'+weekdays[day-1]}
            aria-pressed={days.includes(day)} onClick={()=>setDays(current=>current.includes(day)
              ? current.filter(selected=>selected!==day)
              : [...current,day].sort((a,b)=>a-b))}>每周{weekdays[day-1]}</button>)}
        </div>
      </fieldset>}
      {(mode.kind==='quick' || editingTask) && <>
        <label>房间<select value={roomId} onChange={event=>{
          setRoomId(event.target.value)
          if (!event.target.value) setSaveAsTemplate(false)
        }}>
          <option value="">不指定房间</option>
          {state.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}
        </select></label>
        {!editingTask && <label className="room-editor-checkbox">
          <input type="checkbox" checked={saveAsTemplate} disabled={!roomId} onChange={event=>setSaveAsTemplate(event.target.checked)}/>
          <span>同时保存为模板</span>
        </label>}
      </>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="editor-actions">
        {(isPublishing || editingTask) && <button type="button" className="urgent-toggle" aria-pressed={urgent}
          disabled={busy} title="紧急任务优先展示给家人" onClick={()=>setUrgent(!urgent)}>
          <span aria-hidden="true">!</span>紧急
        </button>}
        <button type="submit" disabled={busy || !title.trim() || descriptionTooLong}>
          {editingTask ? '保存修改' : isPublishing ? (urgent ? '发布紧急任务' : '发布任务') : '保存模板'}
        </button>
      </div>
    </form>
    {mode.kind==='create' && <ChorePresets {...{state,roomId,busy,run,error,close}}
      hasDraft={!!(title || description || days.length || estimate!==15 || icon!=='spark' || background!=='default')}/>}
    {choosingIcon && <Sheet label="选择图标和背景色" close={()=>setChoosingIcon(false)}>
      <div className="room-icon-grid" role="group" aria-label="家务图标">
        {taskIcons.map(option=><button type="button" key={option.id} aria-label={option.label} aria-pressed={icon===option.id}
          onClick={()=>setIcon(option.id)}>
          <TaskIcon icon={option.id}/>
        </button>)}
      </div>
      <fieldset className="room-recurrence">
        <legend>图标背景色</legend>
        <div className="room-background-grid">
          {backgrounds.map(option=><button type="button" key={option.id} data-chore-background={option.id}
            aria-label={option.label} aria-pressed={background===option.id} onClick={()=>setBackground(option.id)}>
            {background===option.id && <span aria-hidden="true">✓</span>}
          </button>)}
        </div>
      </fieldset>
      <button type="button" className="room-background-done" onClick={()=>setChoosingIcon(false)}>完成</button>
    </Sheet>}
  </Sheet>
}
