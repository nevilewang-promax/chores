import {useEffect, useRef, useState} from 'react'
import type {Action, HomeState, OwnedItem, Placement} from './api'
import {ZoneSheet} from './ZoneSheet'
import type {Zone} from './studio/zones'
import {Sheet} from './Sheet'
import {fits, initialPlacement, position, samePiece, portable, supportingSurface, surfaceName, nextSurface, onSurface, gridStep} from './studio/layout'
import {startWorld, thumbnails} from './studio/World'
import './studio/studio.css'

const paths = {
  cancel:'M6 6l12 12M6 18L18 6',
  confirm:'M4 12l5 5L20 6',
  store:'M3 5h18v4H3zM5 9v11h14V9M9 13h6',
  shop:'M3 10v10h18V10M2 9l2-6h16l2 6q-2 4-5 1-3 3-5 0-3 3-5 0-3 3-5-1ZM9 20v-6h6v6',
  stock:'M3 7l9-4 9 4v10l-9 4-9-4ZM3 7l9 4 9-4M12 11v10M8 5l9 4',
  rotate:'M4 10a8 8 0 1 1 2 8M4 4v6h6',
  reset:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  plus:'M5 12h14M12 5v14', minus:'M5 12h14',
}
function Icon({name}:{name:keyof typeof paths}) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>
}

type Props = {state:HomeState;run:Action;busy:boolean;error:string}
let previews:Record<string,string> = {}

export function LivingRoom({state,run,busy,error}:Props) {
  const [zone,setZone]=useState<Zone|'all'|null>(null)
  const [minute,setMinute]=useState(0)
  useEffect(()=>{
    const timer=window.setInterval(()=>setMinute(value=>value+1),60000)
    return ()=>window.clearInterval(timer)
  },[])
  const [panel,setPanel]=useState<'shop'|'stock'|null>(null)
  const [draft,setDraft]=useState<Placement|null>(null)
  const [unavailable,setUnavailable]=useState(false)
  const canvas=useRef<HTMLCanvasElement>(null)
  const controls=useRef<HTMLDivElement>(null)
  const world=useRef<ReturnType<typeof startWorld>|null>(null)
  const initial=useRef(state)
  useEffect(()=>{
    try {
      world.current=startWorld(canvas.current!,initial.current,setDraft,()=>controls.current,setZone)
    } catch (reason) {
      console.error(reason)
      setUnavailable(true)
    }
    return ()=>{world.current?.destroy();world.current=null}
  },[])
  useEffect(()=>{world.current?.update(state,draft,busy)},[state,draft,busy,minute])

  const selected=state.items.find(i=>i.id===draft?.itemId)
  const valid=draft && fits(state,draft)
  const placed=draft && state.furniture.some(p=>samePiece(p,draft))
  const support=draft && supportingSurface(state,draft)
  function movePiece(piece:Placement,x:number,z:number) {
    if(!selected) return
    const top=support && onSurface(support,selected,piece,x,z)
    if(top || !support) setDraft(top || position(selected,piece,x,z))
  }
  const editing=!!draft
  useEffect(()=>{ if(editing) canvas.current?.focus({preventScroll:true}) },[editing])
  function edit(piece:OwnedItem) {
    setPanel(null)
    setDraft(initialPlacement(state,piece))
  }
  async function save(remove=false) {
    if (!draft) return
    const {itemId,ownerId}=draft
    if(await run('/api/place',remove ? {itemId,ownerId,remove:true} : draft)) setDraft(null)
  }
  function open(which:'shop'|'stock') {
    if(!unavailable && !Object.keys(previews).length) {
      try { previews=thumbnails(state.items.map(i=>i.id)) } catch (reason) { console.warn(reason) }
    }
    setPanel(which)
  }
  const products=panel==='stock' ? state.inventory : state.items.map(item=>({itemId:item.id,ownerId:state.profile.id}))
  return <div className="studio" onKeyDown={event=>{
    if(!draft || busy) return
    if(event.key==='Escape') { setDraft(null); return }
    const delta:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
    const offset=delta[event.key]
    if(!offset) return
    event.preventDefault()
    movePiece(draft,draft.x+offset[0]*gridStep,draft.z+offset[1]*gridStep)
  }}>
    <canvas ref={canvas} tabIndex={0} aria-label="北欧小屋，拖动平移，双指缩放，长按家具调整位置，编辑时按方向键移动，Esc 取消"/>
    {unavailable && <p className="studio-message">当前浏览器无法启动 3D 视图，请启用 WebGL 2 后刷新。</p>}
    <div className="studio-top">
      <span className="studio-coins"><span aria-hidden="true">✦</span> {state.profile.balance}<span className="coin-label">金币</span></span>
      {draft && selected && portable(draft.itemId) && <div className="studio-actions">
        <button disabled={busy} onClick={()=>setDraft(nextSurface(state,selected,draft))}>{surfaceName(state,draft)} · 切换台面</button>
      </div>}
      {!draft && <div className="studio-actions">
        <button onClick={()=>open('shop')}><Icon name="shop"/>商店</button>
        <button onClick={()=>open('stock')}><Icon name="stock"/>仓库</button>
      </div>}
    </div>
    <div className="camera-controls">
      <button aria-label="旋转视角 90 度" title="旋转视角" onClick={()=>world.current?.rotate()}><Icon name="rotate"/></button>
      <button aria-label="恢复默认视角" title="恢复默认视角" onClick={()=>world.current?.rotate(true)}><Icon name="reset"/></button>
      <button aria-label="放大" onClick={()=>world.current?.zoomBy(1.25)}><Icon name="plus"/></button>
      <button aria-label="缩小" onClick={()=>world.current?.zoomBy(.8)}><Icon name="minus"/></button>
    </div>
    {draft && selected && <div ref={controls} className="placement-controls" role="group" aria-label={selected.title+'摆放操作'}>
      <button className="cancel-place" aria-label="取消" title="取消" disabled={busy} onClick={()=>setDraft(null)}>
        <Icon name="cancel"/>
      </button>
      {placed && <button className="store-piece" aria-label="收回" title="收回仓库" disabled={busy} onClick={()=>void save(true)}>
        <Icon name="store"/>
      </button>}
      {selected.slot!=='wall' && <button className="turn-piece" aria-label="旋转" title="旋转家具" disabled={busy} onClick={()=>{
        movePiece({...draft,rotation:(draft.rotation+90)%360},draft.x,draft.z)
      }}><Icon name="rotate"/></button>}
      <button className="confirm-place" aria-label="放好" title={valid?'放好':'此处空间不足'} disabled={busy||!valid} onClick={()=>void save()}>
        <Icon name="confirm"/>
      </button>
    </div>}
    {!draft && <button className="zone-open" onClick={()=>setZone('all')}>区域任务</button>}
    {zone && <ZoneSheet {...{state,run,busy,error,zone,setZone}}/>}
    {panel && <Sheet label={panel==='stock'?'家庭仓库':'家具商店'} close={()=>setPanel(null)}>
      <div className="section-head"><h2>{panel==='stock'?'家庭仓库':'家具商店'}</h2><span className="balance">◈ {state.profile.balance} 金币</span></div>
      {error && <p role="alert" className="error">{error}</p>}
      {!products.length && <p className="empty">家里还没有家具，去商店看看吧。</p>}
      <ul className="inventory">{products.map(piece=>{
        const item=state.items.find(i=>i.id===piece.itemId)!
        const owned=panel==='stock'||item.owned
        const inRoom=state.furniture.some(p=>samePiece(p,piece))
        const owner=state.members.find(m=>m.id===piece.ownerId)
        return <li key={piece.ownerId+piece.itemId}>
          {previews[item.id] && <img className="studio-preview" src={previews[item.id]} alt=""/>}
          <div className="product-info">
            <h3>{item.title}</h3>
            <p className="muted">{panel==='stock' ? owner?.name : item.price+' 金币'}</p>
            {owned ? <button className="secondary" disabled={busy||unavailable} onClick={()=>edit(piece)}>{inRoom?'调整位置':'摆放'}</button>
              : <button disabled={busy||state.profile.balance<item.price} onClick={()=>void run('/api/purchase',{itemId:item.id})}>{state.profile.balance<item.price?'金币不足':'购买'}</button>}
          </div>
        </li>
      })}</ul>
    </Sheet>}
  </div>
}
