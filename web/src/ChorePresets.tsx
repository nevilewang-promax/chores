import {useState} from 'react'
import type {ChoreBackground} from './api'
import type {RoomTaskProps} from './TaskEditor'
import {TaskIcon} from './TaskIcon'

function group(category:string, background:ChoreBackground, entries:[string, number, string][]) {
  return entries.map(([title,estimate,icon])=>({category, details:{title,estimate,icon,background}}))
}

const presets = [
  ...group('厨房','sand',[
    ['洗碗',15,'dish'],['擦厨房台面',10,'spark'],['做饭',40,'cooking'],['清洗水槽',5,'dish'],
    ['清洁灶台',10,'spark'],['整理冰箱',20,'trash'],['清洗油烟机',30,'spark'],['倒厨余垃圾',5,'trash'],
  ]),
  ...group('客厅','mint',[
    ['清扫地面',20,'broom'],['整理沙发',5,'spark'],['擦茶几',5,'spark'],['给绿植浇水',5,'plant'],
    ['清洁地毯',15,'broom'],['整理书架',15,'spark'],
  ]),
  ...group('卫生间','sky',[
    ['清洁洗手台',10,'spark'],['刷马桶',10,'broom'],['擦镜子',5,'window'],['清洗淋浴区',20,'spark'],
    ['清理地漏',5,'trash'],['更换毛巾',5,'laundry'],['补充洗漱用品',5,'spark'],
  ]),
  ...group('卧室','lavender',[
    ['整理床铺',5,'bed'],['更换床单被套',15,'bed'],['整理衣柜',20,'laundry'],
    ['擦床头柜',5,'spark'],['清扫床底',10,'broom'],
  ]),
  ...group('洗衣','sky',[
    ['洗衣服',10,'laundry'],['晾衣服',10,'laundry'],['收衣服',5,'laundry'],['叠放衣物',15,'laundry'],
    ['熨烫衣物',20,'laundry'],['清洁洗衣机',15,'spark'],
  ]),
  ...group('宠物','peach',[
    ['喂宠物',5,'pet'],['清洗食盆和水碗',5,'dish'],['遛狗',30,'pet'],['清理猫砂盆',10,'trash'],
    ['给宠物梳毛',10,'pet'],
  ]),
  ...group('通用','mint',[
    ['倒垃圾',5,'trash'],['垃圾分类',10,'trash'],['吸尘',15,'broom'],['拖地',15,'broom'],
    ['擦窗户',20,'window'],['家具除尘',10,'spark'],['清洗垃圾桶',10,'trash'],['采购日用品',30,'spark'],
  ]),
]
const categories = [...new Set(presets.map(item=>item.category))]

export function ChorePresets({state,roomId,busy,run,error,close,hasDraft}:RoomTaskProps & {
  roomId:string;close:()=>void;hasDraft:boolean
}) {
  const room = state.rooms.find(item=>item.id===roomId)
  const [category,setCategory] = useState(()=>categories.find(name=>room?.name.includes(name)) ?? '通用')
  const [picked,setPicked] = useState<string[]>([])
  const existing = new Set(state.templates.filter(item=>item.roomId===roomId).map(item=>item.title.trim()))
  const selected = picked.filter(title=>!existing.has(title))

  async function add() {
    const templates = presets.filter(item=>selected.includes(item.details.title)).map(item=>item.details)
    if (await run('/api/templates/import',{roomId,templates})) {
      setPicked([])
      if (!hasDraft) close()
    }
  }

  return <section className="presets" aria-label="常用家务">
    <h2>常用家务</h2>
    <p>可多选加入「{room?.name}」，只保存模板，不会自动发布。</p>
    <div className="preset-tabs" role="group" aria-label="家务分类">
      {categories.map(name=><button type="button" key={name} aria-pressed={name===category}
        onClick={()=>setCategory(name)}>{name}</button>)}
    </div>
    {presets.filter(item=>item.category===category).map(({details:{title,icon,background,estimate}})=>{
      const added = existing.has(title)
      const checked = selected.includes(title)
      return <button type="button" className="preset-row" key={title} aria-pressed={checked}
        disabled={busy || added} onClick={()=>setPicked(checked ? selected.filter(value=>value!==title) : [...selected,title])}>
        <TaskIcon icon={icon} background={background}/>
        <span>{title}</span><small>{estimate} 分钟</small>
        {added ? <small>已添加</small> : <span className="preset-check" aria-hidden="true">{checked && '✓'}</span>}
      </button>
    })}
    {selected.length>0 && <div className="preset-actions">
      {error && <p className="error">{error}</p>}
      <button type="button" disabled={busy} onClick={()=>setPicked([])}>清空选择</button>
      <button type="button" disabled={busy || !room} onClick={add}>添加 {selected.length} 个模板</button>
    </div>}
  </section>
}
