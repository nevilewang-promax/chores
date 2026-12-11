import {useState} from 'react'
import type {FormEvent} from 'react'
import {today} from './api'
import type {Action, HomeState, Template} from './api'

type TaskDraft = {title:string; estimate:number; dueDate:string; templateId?:string}

export function Family({state,run,busy}:{state:HomeState;run:Action;busy:boolean}) {
  const [roomName,setRoomName] = useState('')
  const [newTemplate,setNewTemplate] = useState({roomId:'',title:'',estimate:'15'})
  const [drafts,setDrafts] = useState<TaskDraft[]>([])
  const [custom,setCustom] = useState({title:'',estimate:'15',dueDate:today()})
  const [roomEdit,setRoomEdit] = useState<{id:string;name:string}|null>(null)
  const [editTemplate,setEditTemplate] = useState<Template|null>(null)
  const [deleteTarget,setDeleteTarget] = useState<{path:string;label:string}|null>(null)
  const roomId = state.rooms.find(room=>room.id===newTemplate.roomId)?.id || state.rooms[0]?.id || ''

  async function addRoom(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (roomName.trim() && await run('/api/rooms',{name:roomName.trim()})) setRoomName('')
  }

  async function saveTemplate(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = newTemplate.title.trim()
    if (title && await run('/api/templates',{roomId,title,estimate:Number(newTemplate.estimate)})) setNewTemplate({...newTemplate,title:''})
  }

  return <>
    <header className="page-head"><p className="eyebrow">{state.household?.name}</p><h1>家庭计划</h1></header>
    <section className="panel stack">
      <h2>批量发布</h2>
      {!!state.templates.length && <div className="chips">{state.templates.map(template=><button
        type="button" className="secondary" key={template.id} onClick={()=>setDrafts([...drafts,{title:template.title,estimate:template.estimate,dueDate:today(),templateId:template.id}])}>＋ {template.title}</button>)}</div>}
      <form className="form-grid" onSubmit={event=>{
        event.preventDefault()
        if (!custom.title.trim()) return
        setDrafts([...drafts,{...custom,title:custom.title.trim(),estimate:Number(custom.estimate)}])
        setCustom({...custom,title:''})
      }}>
        <label>家务名称<input required value={custom.title} onChange={event=>setCustom({...custom,title:event.target.value})}/></label>
        <label>预计分钟<input required type="number" min="1" value={custom.estimate} onChange={event=>setCustom({...custom,estimate:event.target.value})}/></label>
        <label>日期<input required type="date" value={custom.dueDate} onChange={event=>setCustom({...custom,dueDate:event.target.value})}/></label>
        <button className="secondary">加入待发布</button>
      </form>
      {!!drafts.length && <form className="stack" onSubmit={async event=>{
        event.preventDefault()
        if (await run('/api/tasks',{tasks:drafts})) setDrafts([])
      }}>
        <ul className="rows">{drafts.map((draft,index)=><li key={index}>
          <div><strong>{draft.title}</strong><p className="muted">{draft.estimate} 分钟</p></div>
          <input type="date" aria-label={draft.title+'的截止日期'} required value={draft.dueDate} onChange={event=>setDrafts(drafts.map((item,itemIndex)=>itemIndex===index?{...item,dueDate:event.target.value}:item))}/>
          <button type="button" className="text-button" onClick={()=>setDrafts(drafts.filter((_,itemIndex)=>index!==itemIndex))}>移除</button>
        </li>)}</ul>
        <button disabled={busy}>发布 {drafts.length} 项家务</button>
      </form>}
    </section>
    <section className="panel stack">
      <h2>房间</h2>
      <form className="inline-form" onSubmit={addRoom}>
        <label>房间名称<input required value={roomName} onChange={event=>setRoomName(event.target.value)} placeholder="例如 厨房"/></label>
        <button disabled={busy}>添加房间</button>
      </form>
      {!!state.rooms.length && <ul className="rows">{state.rooms.map(room=><li key={room.id}>
        {room.id===roomEdit?.id ? <form className="inline-form" onSubmit={async event=>{
          event.preventDefault()
          if (roomEdit.name.trim() && await run('/api/rooms/'+room.id,{name:roomEdit.name.trim()},'PATCH')) setRoomEdit(null)
        }}>
          <label>房间名称<input required value={roomEdit.name} onChange={event=>setRoomEdit({...roomEdit,name:event.target.value})}/></label>
          <button disabled={busy}>保存</button><button type="button" className="text-button" onClick={()=>setRoomEdit(null)}>取消</button>
        </form> : <><strong>{room.name}</strong><div className="row-actions">
          <button className="text-button" onClick={()=>setRoomEdit(room)}>编辑</button>
          <button className="text-button danger" onClick={()=>setDeleteTarget({path:'/api/rooms/'+room.id,label:room.name})}>删除</button>
        </div></>}
      </li>)}</ul>}
    </section>
    <section className="panel stack">
      <h2>家务模板</h2>
      {state.rooms.length ? <form className="form-grid" onSubmit={saveTemplate}>
        <label>房间<select value={roomId} onChange={event=>setNewTemplate({...newTemplate,roomId:event.target.value})}>{state.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
        <label>名称<input required value={newTemplate.title} onChange={event=>setNewTemplate({...newTemplate,title:event.target.value})}/></label>
        <label>预计分钟<input required type="number" min="1" value={newTemplate.estimate} onChange={event=>setNewTemplate({...newTemplate,estimate:event.target.value})}/></label>
        <button disabled={busy}>添加模板</button>
      </form> : <p className="muted">添加房间后可创建模板。</p>}
      {!!state.templates.length && <ul className="rows">{state.templates.map(template=><li key={template.id}>
        {editTemplate?.id===template.id ? <form className="form-grid" onSubmit={async event=>{
          event.preventDefault()
          const {roomId,title,estimate}=editTemplate
          if (title.trim() && await run('/api/templates/'+template.id,{roomId,title:title.trim(),estimate},'PATCH')) setEditTemplate(null)
        }}>
          <label>房间<select value={editTemplate.roomId} onChange={event=>setEditTemplate({...editTemplate,roomId:event.target.value})}>{state.rooms.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
          <label>名称<input required value={editTemplate.title} onChange={event=>setEditTemplate({...editTemplate,title:event.target.value})}/></label>
          <label>预计分钟<input required type="number" min="1" value={editTemplate.estimate || ''} onChange={event=>setEditTemplate({...editTemplate,estimate:Number(event.target.value)})}/></label>
          <div className="row-actions"><button disabled={busy}>保存</button><button type="button" className="text-button" onClick={()=>setEditTemplate(null)}>取消</button></div>
        </form> : <>
          <div><strong>{template.title}</strong><p className="muted">{state.rooms.find(room=>room.id===template.roomId)?.name} · {template.estimate} 分钟</p></div>
          <div className="row-actions"><button className="text-button" onClick={()=>setEditTemplate(template)}>编辑</button><button className="text-button danger" onClick={()=>setDeleteTarget({path:'/api/templates/'+template.id,label:template.title})}>删除</button></div>
        </>}
      </li>)}</ul>}
    </section>
    {deleteTarget && <div className="confirmation panel" role="alert">
      <p>删除「{deleteTarget.label}」？</p>
      <div className="split"><button className="secondary" onClick={()=>setDeleteTarget(null)}>取消</button><button disabled={busy} onClick={async()=>{if(await run(deleteTarget.path,undefined,'DELETE')) setDeleteTarget(null)}}>确认删除</button></div>
    </div>}
  </>
}
