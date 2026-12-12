import {useState} from 'react'
import type {ChoreBackground} from './api'
import type {RoomTaskProps} from './TaskEditor'
import {TaskIcon} from './TaskIcon'
import {general,roomCategories} from './roomCategories'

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
  ...group('餐厅','sand',[
    ['擦餐桌',5,'spark'],['清洁餐椅',10,'spark'],['清洗餐垫',10,'dish'],['整理餐边柜',15,'dish'],
  ]),
  ...group('书房','mint',[
    ['整理书桌',10,'spark'],['清洁键盘',5,'spark'],['归档文件',15,'spark'],['整理线缆',10,'spark'],
  ]),
  ...group('儿童房','peach',[
    ['收拾玩具',10,'spark'],['整理绘本',5,'spark'],['清洗玩具',15,'dish'],['更换儿童床品',10,'bed'],
  ]),
  ...group('阳台','mint',[
    ['修剪绿植',15,'plant'],['清扫落叶',10,'broom'],['清洁栏杆',10,'window'],['冲洗地面',10,'broom'],
  ]),
  ...group('衣帽间','lavender',[
    ['整理挂衣区',15,'laundry'],['收纳换季衣物',30,'laundry'],['整理配饰',10,'spark'],
  ]),
  ...group('玄关','sand',[
    ['整理鞋柜',10,'spark'],['清洗门垫',10,'broom'],['拆收快递',5,'trash'],
  ]),
  ...group('储藏室','sky',[
    ['整理货架',20,'spark'],['盘点库存',15,'spark'],['清理过期物品',10,'trash'],
  ]),
  ...group('洗衣房','sky',[
    ['洗衣服',10,'laundry'],['晾衣服',10,'laundry'],['收衣服',5,'laundry'],['叠放衣物',15,'laundry'],
    ['熨烫衣物',20,'laundry'],['清洁洗衣机',15,'spark'],
  ]),
  ...group('宠物区','peach',[
    ['喂宠物',5,'pet'],['清洗食盆和水碗',5,'dish'],['遛狗',30,'pet'],['清理猫砂盆',10,'trash'],
    ['给宠物梳毛',10,'pet'],
  ]),
  ...group(general,'mint',[
    ['倒垃圾',5,'trash'],['垃圾分类',10,'trash'],['吸尘',15,'broom'],['拖地',15,'broom'],
    ['擦窗户',20,'window'],['家具除尘',10,'spark'],['清洗垃圾桶',10,'trash'],['采购日用品',30,'spark'],
  ]),
]

export function ChorePresets({state,roomId,busy,run,error,close,hasDraft}:RoomTaskProps & {
  roomId:string;close:()=>void;hasDraft:boolean
}) {
  const room = state.rooms.find(item=>item.id===roomId)
  const tags = room ? roomCategories(room) : []
  const available = presets.filter(item=>tags.includes(item.category) || item.category===general)
  const [picked,setPicked] = useState<string[]>([])
  const existing = new Set(state.templates.filter(item=>item.roomId===roomId).map(item=>item.title.trim()))
  const selected = available.filter(({details})=>picked.includes(details.title) && !existing.has(details.title))

  async function add() {
    const templates = selected.map(item=>item.details)
    if (await run('/api/templates/import',{roomId,templates})) {
      setPicked([])
      if (!hasDraft) close()
    }
  }

  return <section className="presets" aria-label="常用家务">
    <div className="preset-heading">
      <h2>常用家务</h2>
      <button type="button" onClick={event=>{
        const sheet = event.currentTarget.closest('dialog')
        sheet?.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'})
      }}>↑ 回到顶部</button>
    </div>
    <div className="room-type-tags">{tags.map(tag=><span key={tag}>{tag}</span>)}</div>
    <p>可多选加入「{room?.name}」，只保存模板，不会自动发布。</p>
    {available.map(({details:{title,icon,background,estimate}})=>{
      const added = existing.has(title)
      const checked = !added && picked.includes(title)
      return <button type="button" className="preset-row" key={title} aria-pressed={checked}
        disabled={busy || added} onClick={()=>setPicked(checked ? picked.filter(value=>value!==title) : [...picked,title])}>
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
