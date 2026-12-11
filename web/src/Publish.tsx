import {useEffect,useRef,useState} from 'react'
import type {PointerEvent} from 'react'
import {TaskEditor,TaskIcon} from './TaskEditor'
import type {RoomTaskProps,TaskEdit} from './TaskEditor'

type Gesture = {id:number; x:number; y:number; horizontal:boolean}

export function Publish(props:RoomTaskProps) {
  const {state,busy} = props
  const [roomId,setRoomId] = useState(state.rooms[0]?.id)
  const [editor,setEditor] = useState<TaskEdit|null>(null)
  const [shift,setShift] = useState(0)
  const tabBar = useRef<HTMLDivElement>(null)
  const selectedTab = useRef<HTMLButtonElement>(null)
  const gesture = useRef<Gesture|null>(null)
  const suppressClick = useRef(false)
  const roomIndex = Math.max(0,state.rooms.findIndex(room=>room.id===roomId))
  const room = state.rooms[roomIndex]
  const templates = state.templates.filter(item=>item.roomId===room?.id)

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
    {room ? <>
      <div className="room-tabs" aria-label="选择房间" role="group" ref={tabBar}>
        {state.rooms.map(option=><button type="button" key={option.id} ref={option.id===room.id ? selectedTab : null}
          aria-pressed={option.id===room.id} onClick={()=>setRoomId(option.id)}>{option.name}</button>)}
      </div>
      <div className="room-task-page" aria-label={room.name+'的家务模板'}
        onPointerDown={trackStart} onPointerMove={trackMove} onPointerUp={trackEnd}
        onPointerCancel={()=>{gesture.current=null;setShift(0)}}
        onClickCapture={event=>{if(suppressClick.current && event.detail){event.preventDefault();event.stopPropagation();suppressClick.current=false}}}>
        <div className="room-task-page-inner" style={shift ? {transform:`translateX(${shift}px)`} : undefined}>
          {templates.length ? <ul className="room-task-grid">{templates.map(item=><li key={item.id}>
            <button type="button" className="room-task-card" aria-label={'编辑模板 '+item.title}
              onClick={()=>setEditor({kind:'edit',template:item})} disabled={busy}>
              <TaskIcon icon={item.icon}/>
              <strong>{item.title}</strong>
              <small>{item.estimate} 分钟</small>
            </button>
            <button type="button" className="room-template-plus" aria-label={'发布家务 '+item.title}
              onClick={()=>setEditor({kind:'publish',template:item})} disabled={busy}><span aria-hidden="true">＋</span></button>
          </li>)}</ul> : <p className="room-task-empty">这个房间还没有家务模板。</p>}
          <button type="button" className="room-template-new" onClick={()=>setEditor({kind:'create',roomId:room.id})}
            disabled={busy}>＋ 新建模板</button>
        </div>
      </div>
    </> : <p className="room-task-empty">在家庭设置中添加房间，即可创建家务模板。</p>}
    {editor && <TaskEditor {...props} mode={editor} close={()=>setEditor(null)}/>}
  </section>
}
