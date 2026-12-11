import {useState} from 'react'
import type {Action, HomeState} from './api'
import {Furniture, itemName, Scene, slotNames} from './Scene'

export function LivingRoom({state,run,busy}:{state:HomeState;run:Action;busy:boolean}) {
  const [owned,setOwned] = useState(false)
  const [slot,setSlot] = useState('')
  const slots = [...new Set(state.items.map(item=>item.slot))]
  const items = state.items.filter(item=>(!owned || item.owned) && (!slot || item.slot===slot))
  return <>
    <header className="page-head"><p className="eyebrow">{state.household?.name}</p><h1>共享客厅</h1></header>
    <Scene placements={state.placements}/>
    <section>
      <div className="section-head"><h2>家具</h2><span className="balance">◈ {state.profile.balance} 点</span></div>
      <div className="inventory-controls">
        <div className="segmented" aria-label="家具视图">
          <button aria-pressed={!owned} onClick={()=>setOwned(false)}>商店</button><button aria-pressed={owned} onClick={()=>setOwned(true)}>已拥有</button>
        </div>
        <label>槽位<select value={slot} onChange={event=>setSlot(event.target.value)}><option value="">全部</option>{slots.map(value=><option value={value} key={value}>{slotNames[value]||value}</option>)}</select></label>
      </div>
      {items.length ? <ul className="inventory">{items.map(item=>{
        const placed = state.placements[item.slot]===item.id
        return <li key={item.id}>
          <div className="product-art"><Furniture id={item.id}/></div>
          <div className="product-info">
            <h3>{itemName(item)}</h3>
            <p className="muted">{slotNames[item.slot]||item.slot} · {item.owned ? '已拥有' : item.price+' 点'}</p>
            {item.owned ? <button className="secondary" disabled={busy||placed} onClick={()=>void run('/api/place',{itemId:item.id})}>{placed ? '已摆放' : '摆放'}</button>
              : <button disabled={busy||state.profile.balance<item.price} onClick={()=>void run('/api/purchase',{itemId:item.id})}>{state.profile.balance<item.price ? '积分不足' : '购买'}</button>}
          </div>
        </li>
      })}</ul> : <p className="empty">这个分类暂无家具。</p>}
    </section>
  </>
}

export function Stats({state}:{state:HomeState}) {
  const completed = state.tasks.filter(task=>task.status==='completed')
  const members = [...state.members].sort((a,b)=>b.minutes-a.minutes)
  const longest = Math.max(1,...members.map(member=>member.minutes))
  return <>
    <header className="page-head"><p className="eyebrow">{state.household?.name}</p><h1>家庭记录</h1></header>
    <section className="panel stack"><h2>本周家务时间</h2>
      {members.length ? <ul className="stats">{members.map(member=><li key={member.id}>
        <div><strong>{member.name}</strong><span>{member.minutes} 分钟</span></div>
        <progress value={member.minutes} max={longest}>{member.minutes} 分钟</progress>
      </li>)}</ul> : <p className="muted">本周暂无成员记录。</p>}
    </section>
    <section><div className="section-head"><h2>完成记录</h2></div>
      {completed.length ? <ul className="rows">{completed.map(task=><li key={task.id}>
        <div><strong>{task.title}</strong><p className="muted">{state.members.find(member=>member.id===task.assigneeId)?.name||'家庭成员'}</p></div><span>{task.minutes ?? 0} 分钟</span>
      </li>)}</ul> : <p className="empty">完成家务后会显示在这里。</p>}
    </section>
  </>
}
