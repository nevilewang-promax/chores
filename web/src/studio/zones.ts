import type {HomeState,Task} from '../api'
import {roomCategories} from '../roomCategories'

export const zoneNames={kitchen:'厨房',bathroom:'卫生间',living:'客厅',bedroom:'就寝区',dining:'餐厅',entry:'玄关',balcony:'阳台'}
export type Zone=keyof typeof zoneNames
export const zones=Object.keys(zoneNames) as Zone[]
const mapping:Record<string,Zone>={
  厨房:'kitchen',卫生间:'bathroom',客厅:'living',卧室:'bedroom',餐厅:'dining',玄关:'entry',阳台:'balcony',
  儿童房:'bedroom',衣帽间:'bedroom',洗衣房:'balcony',储藏室:'entry',宠物区:'living',书房:'living',
}

export function floorZone(x:number,z:number):Zone {
  if(z < -2.5 && x>=-1.22 && x<=3.02) return 'balcony'
  if(z > 2.5 && x>=-2.9 && x<=-1.17) return 'entry'
  if(x < -1.45 && z < -.4) return 'bathroom'
  if(x < -2.35 && z >= -.4) return 'kitchen'
  return x>=1.15?'bedroom':x<-.55?'dining':'living'
}

export function zoneTasks(home:HomeState) {
  const groups=Object.fromEntries(zones.map(z=>[z,[] as Task[]])) as Record<Zone,Task[]>
  const rooms=new Map((home.rooms??[]).map(room=>[room.id,roomCategories(room).map(c=>mapping[c]).find(Boolean)]))
  for(const task of home.tasks??[]) {
    if(task.status==='completed') continue
    const zone=(task.roomId && rooms.get(task.roomId)) || 'living'
    groups[zone].push(task)
  }
  return groups
}

export function dirtLevel(tasks:Task[],now:number) {
  if(!tasks.length) return 0
  let oldest=0
  for(const t of tasks) {
    const published=Date.parse(t.publishedAt??'')
    if(Number.isFinite(published)) oldest=Math.max(oldest,(now-published)/3600000)
  }
  return Math.min(3,tasks.length+(oldest>=72?2:oldest>=24?1:0))
}
