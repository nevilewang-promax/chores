import {useEffect,useRef,useState} from 'react'
import type {PointerEvent} from 'react'
import type {Room} from './api'
import {categories,general,roomCategories,suggestCategories} from './roomCategories'
import {Sheet} from './Sheet'
import {TaskIcon} from './TaskIcon'
import {TaskEditor,selectedWeekdays,weekdays} from './TaskEditor'
import type {RoomTaskProps,TaskEdit} from './TaskEditor'

type Gesture = {id:number; x:number; y:number; horizontal:boolean}

function RoomEditor({room,busy,error,save,close}:{
  room:Room|null;busy:boolean;error:string;save:(name:string,tags:string[])=>void;close:()=>void
}) {
  const [name,setName] = useState(room?.name ?? '')
  const [manual,setManual] = useState<string[]|null>(room ? roomCategories(room) : null)
  const [expanded,setExpanded] = useState(false)
  const tags = manual ?? suggestCategories(name)
  function toggle(tag:string) {
    if (tag===general) return setManual([general])
    const next = tags.includes(tag) ? tags.filter(item=>item!==tag) : [...tags.filter(item=>item!==general),tag]
    setManual(next.length ? next : [general])
  }
  return <Sheet label={room?'编辑房间':'添加房间'} close={close}>
    <form className="stack" onSubmit={event=>{event.preventDefault();save(name.trim(),tags)}}>
      <label>房间名称<input autoFocus required maxLength={80} value={name} onChange={event=>setName(event.target.value)}/></label>
      <fieldset className="room-types">
        <legend>房间类型</legend>
        <div className="room-type-tags">
          {tags.map(tag=><button type="button" key={tag} onClick={()=>{toggle(tag);setExpanded(true)}}
            aria-label={'移除'+tag} disabled={tag===general}>{tag}{tag!==general && ' ×'}</button>)}
          <button type="button" aria-label="选择房间类型" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起':'＋'}</button>
          {manual && <button type="button" onClick={()=>setManual(null)}>按名称推荐</button>}
        </div>
        {expanded && <div className="room-type-tags room-options">
          {categories.map(tag=><button type="button" key={tag} aria-pressed={tags.includes(tag)}
            onClick={()=>toggle(tag)}>{tag}</button>)}
        </div>}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy || !name.trim()}>{room?'保存修改':'添加房间'}</button>
    </form>
  </Sheet>
}

export function Publish(props:RoomTaskProps) {
  const {state,busy,run,error} = props
  const [roomId,setRoomId] = useState(state.rooms[0]?.id)
  const [editor,setEditor] = useState<TaskEdit|null>(null)
  const [shift,setShift] = useState(0)
  const [roomEditor,setRoomEditor] = useState<Room|null|undefined>(undefined)
  const hold = useRef<number|undefined>(undefined)
  function cancelHold() { window.clearTimeout(hold.current) }
  useEffect(()=>cancelHold,[])
  const [newRoom,setNewRoom] = useState<{name:string;previousIds:Set<string>}|null>(null)
  const tabBar = useRef<HTMLDivElement>(null)
  const selectedTab = useRef<HTMLButtonElement>(null)
  const pageContent = useRef<HTMLDivElement>(null)
  const previousRoom = useRef(roomId)
  const gesture = useRef<Gesture|null>(null)
  const suppressClick = useRef(false)
  const roomIndex = Math.max(0,state.rooms.findIndex(room=>room.id===roomId))
  const room = state.rooms[roomIndex]
  const templates = state.templates.filter(item=>item.roomId===room?.id)
  const [selection,setSelection] = useState<string[]|null>(null)
  const [confirming,setConfirming] = useState(false)
  const selected = templates.filter(item=>selection?.includes(item.id))

  function beginSelection(id:string) {
    cancelHold()
    gesture.current = null
    suppressClick.current = true
    setSelection([id])
  }

  async function removeSelected() {
    if (!room || !selected.length) return
    if (await run('/api/templates/delete',{roomId:room.id,ids:selected.map(item=>item.id)})) {
      setSelection(null)
      setConfirming(false)
    }
  }

  useEffect(()=>{
    if (!newRoom) return
    const added = state.rooms.find(option=>option.name===newRoom.name && !newRoom.previousIds.has(option.id))
    if (added) {
      setRoomId(added.id)
      setNewRoom(null)
    }
  },[newRoom,state.rooms])

  async function saveRoom(name:string,tags:string[]) {
    if (!name || busy) return
    const previousIds = new Set(state.rooms.map(option=>option.id))
    const path = roomEditor ? '/api/rooms/'+roomEditor.id : '/api/rooms'
    if (await run(path,{name,categories:tags},roomEditor?'PATCH':'POST')) {
      if (roomEditor) setRoomId(roomEditor.id)
      else setNewRoom({name,previousIds})
      setRoomEditor(undefined)
    }
  }

  useEffect(()=>{
    const previousIndex = state.rooms.findIndex(option=>option.id===previousRoom.current)
    previousRoom.current = room?.id
    if (previousIndex<0 || previousIndex===roomIndex) return
    window.scrollTo({top:0,behavior:'instant'})
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pageContent.current?.animate([
        {translate:roomIndex>previousIndex ? '48px' : '-48px',opacity:.55},
        {translate:'0px',opacity:1},
      ],{duration:180,easing:'ease-out'})
    }
  },[room?.id,roomIndex,state.rooms])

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
    if (selection) return
    gesture.current = {id:event.pointerId,x:event.clientX,y:event.clientY,horizontal:false}
  }

  function trackMove(event:PointerEvent<HTMLDivElement>) {
    const point = gesture.current
    if (!point || point.id!==event.pointerId) return
    const dx = event.clientX-point.x
    const dy = event.clientY-point.y
    if (!point.horizontal && Math.hypot(dx,dy)>10) {
      cancelHold()
      if (state.rooms.length<2 || Math.abs(dx)<Math.abs(dy)*1.25) {
        gesture.current = null
        return
      }
      point.horizontal = true
      suppressClick.current = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if (point.horizontal) {
      const adjacent = state.rooms[roomIndex+(dx<0 ? 1 : -1)]
      const distance = dx*(adjacent ? .65 : .16)
      setShift(Math.max(-96,Math.min(96,distance)))
    }
  }

  function trackEnd(event:PointerEvent<HTMLDivElement>) {
    cancelHold()
    const point = gesture.current
    if (!point || point.id!==event.pointerId) return
    gesture.current = null
    setShift(0)
    if (!point.horizontal) return
    const dx = event.clientX-point.x
    if (Math.abs(dx)<44 || Math.abs(dx)<Math.abs(event.clientY-point.y)*1.25) return
    const next = state.rooms[roomIndex+(dx<0 ? 1 : -1)]
    if (next) setRoomId(next.id)
  }

  return <section className="room-tasks" aria-label="房间家务">
    <button type="button" className="round-button room-add" disabled={busy || !!selection} aria-label="添加房间" title="添加房间"
      onClick={()=>setRoomEditor(null)}>＋</button>
      <div className="room-tabs" aria-label="选择房间" role="group" ref={tabBar}>
        {state.rooms.map(option=><button type="button" key={option.id} ref={option.id===room.id ? selectedTab : null}
          disabled={!!selection} aria-pressed={option.id===room.id} title="长按编辑房间" aria-keyshortcuts="F2"
          onPointerDown={event=>{
            cancelHold()
            if (event.isPrimary && event.button===0) hold.current=window.setTimeout(()=>setRoomEditor(option),500)
          }}
          onPointerCancel={cancelHold} onPointerLeave={cancelHold} onPointerUp={cancelHold}
          onContextMenu={event=>{event.preventDefault();cancelHold();setRoomEditor(option)}}
          onKeyDown={event=>{if(event.key==='F2') setRoomEditor(option)}}
          onClick={()=>setRoomId(option.id)}>{option.name}</button>)}
      </div>
    {room ? <>
      <div className="room-task-page" aria-label={room.name+'的家务模板'}
        onPointerDown={trackStart} onPointerMove={trackMove} onPointerUp={trackEnd}
        onPointerCancel={()=>{cancelHold();gesture.current=null;setShift(0)}}
        onClickCapture={event=>{if(suppressClick.current && event.detail){event.preventDefault();event.stopPropagation();suppressClick.current=false}}}>
        <div ref={pageContent} className="room-task-page-inner" style={shift ? {transform:`translateX(${shift}px)`} : undefined}>
          {templates.length ? <ul className="room-task-grid">{templates.map(item=>{
            const days = selectedWeekdays(item)
            const frequency = days.length===7 ? '每天' :
              days.length ? '每周'+days.map(day=>weekdays[day-1]).join('、') : ''
            return <li key={item.id}>
            <button type="button" className="room-task-card" aria-label={(selection?'选择模板 ':'编辑模板 ')+item.title+(frequency ? '，'+frequency+'自动发布' : '')}
              aria-pressed={selection?.includes(item.id)} disabled={busy} title={selection?undefined:'长按批量选择'}
              onPointerDown={event=>{
                if (!selection && event.isPrimary && event.button===0) {
                  cancelHold()
                  hold.current=window.setTimeout(()=>beginSelection(item.id),500)
                }
              }}
              onPointerLeave={cancelHold}
              onContextMenu={event=>{event.preventDefault();if(!selection) beginSelection(item.id)}}
              onKeyDown={event=>{if(!selection && event.key==='F2') beginSelection(item.id)}}
              onClick={()=>{
                if (!selection) setEditor({kind:'edit',template:item})
                else setSelection(selection.includes(item.id) ? selection.filter(id=>id!==item.id) : [...selection,item.id])
              }}>
              {selection && <span className="batch-check" aria-hidden="true">{selection.includes(item.id) && '✓'}</span>}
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
            {!selection && <button type="button" className="room-template-plus" aria-label={'发布家务 '+item.title}
              onClick={()=>setEditor({kind:'publish',template:item})} disabled={busy}><span aria-hidden="true">＋</span></button>}
            </li>
          })}</ul> : <p className="room-task-empty">这个房间还没有家务模板。</p>}
        </div>
      </div>
      {selection ? <div className="batch-bar">
        <button className="text-button" onClick={()=>setSelection(null)}>取消</button>
        <button className="secondary" onClick={()=>setSelection(selected.length===templates.length?[]:templates.map(item=>item.id))}>
          {selected.length===templates.length?'取消全选':'全选'}
        </button>
        <button className="delete-templates" disabled={!selected.length || busy} onClick={()=>setConfirming(true)}>删除 ({selected.length})</button>
      </div> : <button type="button" className="room-template-new" onClick={()=>setEditor({kind:'create',roomId:room.id})}
        disabled={busy}>＋ 新建模板</button>}
      {confirming && <Sheet label="删除模板" close={()=>{if(!busy)setConfirming(false)}}>
        <h2>删除这 {selected.length} 个模板？</h2>
        <p>{selected.map(item=>item.title).join('、')}</p>
        <p className="muted">删除后将停止相关定期发布，已发布的任务和历史记录会保留。</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="editor-actions">
          <button className="secondary" disabled={busy} onClick={()=>setConfirming(false)}>取消</button>
          <button className="delete-templates" disabled={busy || !selected.length} onClick={removeSelected}>确认删除</button>
        </div>
      </Sheet>}
    </> : <p className="room-task-empty">添加房间后即可创建家务模板。</p>}
    {roomEditor!==undefined && <RoomEditor room={roomEditor} busy={busy} error={error}
      save={saveRoom} close={()=>{if (!busy) setRoomEditor(undefined)}}/>}
    {editor && <TaskEditor {...props} mode={editor} close={()=>setEditor(null)}/>}
  </section>
}
