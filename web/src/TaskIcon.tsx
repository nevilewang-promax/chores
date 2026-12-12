import type {ChoreBackground} from './api'

export const taskIcons = [
  {id:'spark',symbol:'✧',label:'日常'},
  {id:'broom',symbol:'🧹',label:'扫除'},
  {id:'dish',symbol:'🍽️',label:'餐具'},
  {id:'laundry',symbol:'👕',label:'洗衣'},
  {id:'plant',symbol:'🌿',label:'绿植'},
  {id:'trash',symbol:'🗑️',label:'清理'},
  {id:'bed',symbol:'🛏️',label:'床铺'},
  {id:'window',symbol:'🪟',label:'门窗'},
  {id:'cooking',symbol:'🍳',label:'做饭'},
  {id:'pet',symbol:'🐾',label:'照顾宠物'},
]

export const backgrounds: {id:ChoreBackground;label:string}[] = [
  {id:'default',label:'默认'},
  {id:'mint',label:'薄荷绿'},
  {id:'sky',label:'天空蓝'},
  {id:'lavender',label:'薰衣草紫'},
  {id:'peach',label:'蜜桃粉'},
  {id:'sand',label:'暖沙黄'},
]

export function TaskIcon({icon,background}:{icon?:string;background?:ChoreBackground}) {
  const match = taskIcons.find(option=>option.id===icon)
  return <span className="room-task-icon" data-chore-background={background} aria-hidden="true">{match?.symbol ?? taskIcons[0].symbol}</span>
}
