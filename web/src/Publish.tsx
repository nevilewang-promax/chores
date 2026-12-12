import {useEffect,useRef,useState} from 'react'
import type {FormEvent,PointerEvent} from 'react'
import {Sheet} from './Sheet'
import {TaskIcon} from './TaskIcon'
import {TaskEditor,selectedWeekdays,weekdays} from './TaskEditor'
import type {RoomTaskProps,TaskEdit} from './TaskEditor'

type Gesture = {id:number; x:number; y:number; horizontal:boolean}

export function Publish(props:RoomTaskProps) {
  const {state,busy,run,error} = props
  const [roomId,setRoomId] = useState(state.rooms[0]?.id)
  const [editor,setEditor] = useState<TaskEdit|null>(null)
  const [shift,setShift] = useState(0)
  const [addingRoom,setAddingRoom] = useState(false)
  const [roomName,setRoomName] = useState('')
  const [newRoom,setNewRoom] = useState<{name:string;previousIds:Set<string>}|null>(null)
  const tabBar = useRef<HTMLDivElement>(null)
  const selectedTab = useRef<HTMLButtonElement>(null)
  const gesture = useRef<Gesture|null>(null)
  const suppressClick = useRef(false)
  const roomIndex = Math.max(0,state.rooms.findIndex(room=>room.id===roomId))
  const room = state.rooms[roomIndex]
  const templates = state.templates.filter(item=>item.roomId===room?.id)

  useEffect(()=>{
    if (!newRoom) return
    const added = state.rooms.find(option=>option.name===newRoom.name && !newRoom.previousIds.has(option.id))
    if (added) {
      setRoomId(added.id)
      setNewRoom(null)
    }
  },[newRoom,state.rooms])

  async function addRoom(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = roomName.trim()
    const previousIds = new Set(state.rooms.map(option=>option.id))
    if (name && await run('/api/rooms',{name})) {
      setNewRoom({name,previousIds})
      setAddingRoom(false)
    }
  }

  useEffect(()=>{
    const button = selectedTab.current
    const bar = tabBar.current
    if (!bar || !button) return
    const visible = bar.getBoundingClientRect()
    const active = button.getBoundingClientRect()
    if (active.left<visible.left || active.right>visible.right) {
      bar.scrollBy({left:active.left-(visible.left+visible.width/2)+active.width/2,behavior:'instant'})
    }
  },[room?.id])

  function trackStart(event:PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button!==0) return
    suppressClick.current = false
    gesture.current = {id:event.pointerId,x:event.clientX,y:event.clientY,horizontal:false}
  }

  function trackMove(event:PointerEvent<HTMLDivElement>) {
    const point = gesture.current
    if (!point || point.id!==event.pointerId) return
    const dx = event.clientX-point.x
    const dy = event.clientY-point.y
    if (!point.horizontal && Math.hypot(dx,dy)>10) {
      if (Math.abs(dx)<Math.abs(dy)*1.25) {
        gesture.current = null
        return
      }
      point.horizontal = true
      suppressClick.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (point.horizontal) setShift(Math.max(-32,Math.min(32,dx*.32)))
  }

  function trackEnd(event:PointerEvent<HTMLDivElement>) {
    const point = gesture.current
    gesture.current = null
    setShift(0)
    if (!point?.horizontal || point.id!==event.pointerId) return
    const dx = event.clientX-point.x
    if (Math.abs(dx)<56 || Math.abs(dx)<Math.abs(event.clientY-point.y)*1.25) return
    const next = state.rooms[roomIndex+(dx<0 ? 1 : -1)]
    if (next) setRoomId(next.id)
  }

  return <section className="room-tasks" aria-label="房间家务">
    <button type="button" className="round-button room-add" disabled={busy} aria-label="添加房间" title="添加房间"
      onClick={()=>{setRoomName('');setAddingRoom(true)}}>＋</button>
      <div className="room-tabs" aria-label="选择房间" role="group" ref={tabBar}>
        {state.rooms.map(option=><button type="button" key={option.id} ref={option.id===room.id ? selectedTab : null}
          aria-pressed={option.id===room.id} onClick={()=>setRoomId(option.id)}>{option.name}</button>)}
      </div>
    {room ? <>
      <div className="room-task-page" aria-label={room.name+'的家务模板'}
        onPointerDown={trackStart} onPointerMove={trackMove} onPointerUp={trackEnd}
        onPointerCancel={()=>{gesture.current=null;setShift(0)}}
        onClickCapture={event=>{if(suppressClick.current && event.detail){event.preventDefault();event.stopPropagation();suppressClick.current=false}}}>
        <div className="room-task-page-inner" style={shift ? {transform:`translateX(${shift}px)`} : undefined}>
          {templates.length ? <ul className="room-task-grid">{templates.map(item=>{
            const days = selectedWeekdays(item)
            const frequency = days.length===7 ? '每天' :
              days.length ? '每周'+days.map(day=>weekdays[day-1]).join('、') : ''
            return <li key={item.id}>
            <button type="button" className="room-task-card" aria-label={'编辑模板 '+item.title+(frequency ? '，'+frequency+'自动发布' : '')}
              onClick={()=>setEditor({kind:'edit',template:item})} disabled={busy}>
              <TaskIcon icon={item.icon} background={item.background}/>
              <span className="room-task-meta">
                <strong>{item.title}</strong>
                <small>{item.estimate} 分钟</small>
                {frequency && <span className="room-card-schedule">
                  <span className="recurrence-badge"><span aria-hidden="true">↻ </span>定期</span>
                  <span>{frequency}</span>
                </span>}
              </span>
            </button>
            <button type="button" className="room-template-plus" aria-label={'发布家务 '+item.title}
              onClick={()=>setEditor({kind:'publish',template:item})} disabled={busy}><span aria-hidden="true">＋</span></button>
            </li>
          })}</ul> : <p className="room-task-empty">这个房间还没有家务模板。</p>}
        </div>
      </div>
      <button type="button" className="room-template-new" onClick={()=>setEditor({kind:'create',roomId:room.id})}
        disabled={busy}>＋ 新建模板</button>
    </> : <p className="room-task-empty">添加房间后即可创建家务模板。</p>}
    {addingRoom && <Sheet label="添加房间" close={()=>{if (!busy) setAddingRoom(false)}}>
      <form className="stack" onSubmit={addRoom}>
        <label>房间名称<input autoFocus required maxLength={80} value={roomName} onChange={event=>setRoomName(event.target.value)}/></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy || !roomName.trim()}>添加房间</button>
      </form>
    </Sheet>}
    {editor && <TaskEditor {...props} mode={editor} close={()=>setEditor(null)}/>}
  </section>
}
