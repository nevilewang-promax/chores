import {createClient} from '@supabase/supabase-js'

export type ChoreBackground = 'default'|'mint'|'sky'|'lavender'|'peach'|'sand'
export type Task = {id:string; title:string; description:string; icon:string; background?:ChoreBackground; roomId:string|null; estimate:number; dueDate:string; publishedAt?:string; status:'open'|'claimed'|'completed'; creatorId:string; automaticallyPublished:boolean; urgent:boolean; assigneeId:string|null; minutes:number|null}
export type Room = {id:string; name:string; categories?:string[]}
export type Recurrence = 'none'|'daily'|'weekly'
export type Template = {
  id:string; roomId:string; title:string; description:string; icon:string; background?:ChoreBackground; estimate:number
  recurrence?:Recurrence; recurrenceWeekday?:number|null; recurrenceWeekdays?:number[]|null; recurrenceTimezone?:string|null
}
export type Item = {id:string; title:string; slot:string; price:number; owned:boolean; width:number; depth:number}
export type OwnedItem = {itemId:string; ownerId:string}
export type Placement = OwnedItem & {x:number; z:number; rotation:number}
export type TaskReward = {taskId:string; kind:'task'|'creator'; coins:number}
export type HomeState = {
  household:{id:string; name:string}|null
  profile:{id:string; name:string; balance:number}
  members:{id:string; name:string; minutes:number}[]
  rooms:Room[]
  templates:Template[]
  tasks:Task[]
  rewards?:TaskReward[]
  items:Item[]
  furniture:Placement[]
  inventory:OwnedItem[]
  placements:Record<string,string>
}
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const auth = url && key ? createClient(url, key).auth : null
const apiBase = (import.meta.env.VITE_API_URL || import.meta.env.BASE_URL).replace(/\/$/, '')

export async function api<T>(token:string, path:string, method='GET', data?:unknown, signal?:AbortSignal):Promise<T> {
  const response = await fetch(apiBase+path, {
    method, signal,
    headers: {
      Authorization: 'Bearer '+token,
      ...(method === 'GET' ? {} : {'Idempotency-Key':crypto.randomUUID()}),
      ...(data === undefined ? {} : {'Content-Type':'application/json'}),
    },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  const raw = await response.text()
  let result
  try {
    result = raw ? JSON.parse(raw) : null
  } catch {
    throw new Error('暂时无法连接，请稍后重试。')
  }
  if (!response.ok) throw new Error(result?.error || '操作失败，请重试。')
  return result as T
}

export type Action = (path:string, data?:unknown, method?:string) => Promise<boolean>
export const errorText = (error:unknown) => error instanceof Error ? error.message : '操作失败，请重试。'
export function today() {
  const date = new Date()
  const month = String(date.getMonth()+1).padStart(2,'0')
  const day = String(date.getDate()).padStart(2,'0')
  return `${date.getFullYear()}-${month}-${day}`
}
