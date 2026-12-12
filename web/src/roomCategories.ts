import type {Room} from './api'

const examples = {
  客厅:['起居室','家庭影院','影音室','会客厅','电视房','living room','lounge'],
  卧室:['主卧','次卧','客卧','客房','爸妈房','睡觉的地方','bedroom','guest room'],
  厨房:['中厨','西厨','厨区','烹饪区','做饭区','kitchen'],
  餐厅:['餐区','饭厅','吃饭的地方','dining room'],
  卫生间:['洗手间','浴室','厕所','主卫','客卫','次卫','卫浴','shower room','bathroom','toilet'],
  书房:['工作室','办公室','办公区','电脑房','电竞房','游戏室','阅读角','study','office'],
  儿童房:['宝宝房','小孩房','孩子的房间','玩具房','亲子区','nursery','kids room'],
  阳台:['露台','空中花园','balcony','terrace'],
  洗衣房:['洗衣','晾衣','洗烘区','laundry'],
  衣帽间:['衣柜','更衣室','衣物间','closet','wardrobe'],
  玄关:['门厅','入户','进门处','鞋柜','entryway','hallway'],
  储藏室:['储物','仓库','杂物间','收纳间','storage','pantry'],
  宠物区:['猫房','狗房','猫咪乐园','猫窝','狗窝','宠物','pet room'],
}
export const general = '通用空间'
export const categories = [...Object.keys(examples),general]

// Character bigrams let a longer, unfamiliar name match part of an example.
function features(name:string) {
  const chars = Array.from(name.toLowerCase().replace(/\s/g,''))
  return new Set(chars.slice(1).map((char,index)=>chars[index]+char))
}
const samples = Object.entries(examples).flatMap(([category,names])=>
  names.map(name=>({category,grams:features(name)})))

export function suggestCategories(name:string) {
  const normalized = name.trim().replace(/客餐厅/g,'客厅餐厅').replace(/厨餐厅/g,'厨房餐厅')
  const direct = Object.keys(examples).filter(category=>normalized.includes(category))
  if (normalized.includes('阳台') && !direct.includes('洗衣房')) direct.push('洗衣房')
  if (direct.length) return direct
  if (/^.{1,5}的房间$/.test(normalized)) return ['卧室']
  const grams = features(normalized)
  let best = general
  let score = .49
  for (const sample of samples) {
    let shared = 0
    for (const gram of sample.grams) if (grams.has(gram)) shared++
    if (!shared || (shared===1 && sample.grams.size>1)) continue
    const similarity = shared / Math.sqrt(grams.size * sample.grams.size)
    if (similarity>score) {
      score = similarity
      best = sample.category
    }
  }
  return [best]
}

export function roomCategories(room:Room) {
  return room.categories?.length ? room.categories : suggestCategories(room.name)
}
