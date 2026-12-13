import type {HomeState, OwnedItem, Placement, Item} from '../api'

export const studio = {width:7, depth:5, height:2.65, bathRight:-1.45, bathFront:-0.4, kitchenEdge:-2.8}
export const gridStep = 0.2

// Snap centres to the same lattice as the floor guides, with flush wall contact at the edges.
function snap(value:number, min:number, max:number) {
  if (value < min+.08) return min
  if (value > max-.08) return max
  const aligned = Math.round(value/gridStep)*gridStep
  return Math.max(min,Math.min(max,Number(aligned.toFixed(3))))
}

export const samePiece = (a:OwnedItem,b:OwnedItem) => a.itemId===b.itemId && a.ownerId===b.ownerId

export function footprint(item:Item, rotation:number) {
  return rotation%180 ? [item.depth,item.width] : [item.width,item.depth]
}

function layer(id:string) {
  if (id==='wall-print') return 'wall'
  if (id==='welcome-mat' || id==='rug') return 'rug'
  return 'floor'
}

export const portable = (id:string) => ['small-plant','books','table-lamp'].includes(id)
type Surface = {left:number;right:number;back:number;front:number;height:number;name:string}
// Match the west kitchen in Fixtures.ts. The gap between these tops is the sink.
const kitchen:Surface[] = [
  {left:-3.46,right:-2.90,back:-.33,front:.26,height:1.99,name:'冰箱顶'},
  {left:-3.45,right:-2.85,back:.91,front:2.44,height:.911,name:'料理台'},
]
function topOf(home:HomeState,p:Placement):Surface|undefined {
  if(p.itemId!=='cabinet' && p.itemId!=='dining-table') return
  const item=home.items.find(i=>i.id===p.itemId)!
  const [w,d]=footprint(item,p.rotation)
  return {left:p.x-w/2,right:p.x+w/2,back:p.z-d/2,front:p.z+d/2,
    height:p.itemId==='cabinet' ? .677 : .773,name:item.title}
}
export function surfaces(home:HomeState) {
  return [...kitchen,...home.furniture.map(p=>topOf(home,p)).filter(s=>s!==undefined)]
}
function contains(s:Surface,p:Placement,w:number,d:number) {
  return p.x-w/2>=s.left-1e-6 && p.x+w/2<=s.right+1e-6 &&
    p.z-d/2>=s.back-1e-6 && p.z+d/2<=s.front+1e-6
}
export function supportingSurface(home:HomeState,p:Placement) {
  if(!portable(p.itemId)) return
  const [w,d]=footprint(home.items.find(i=>i.id===p.itemId)!,p.rotation)
  return surfaces(home).find(s=>contains(s,p,w,d))
}
export function surfaceName(home:HomeState,p:Placement) {
  const support=supportingSurface(home,p)
  if(support===kitchen[1] && p.z>=1.53 && p.z<=2.11) return '灶台'
  return support?.name ?? '地面'
}
export function elevation(home:HomeState,p:Placement) {
  const support=supportingSurface(home,p)
  if(!support) return 0
  const [w,d]=footprint(home.items.find(i=>i.id===p.itemId)!,p.rotation)
  return support===kitchen[1] && Math.abs(p.z-1.82)<.291+d/2 && Math.abs(p.x+3.142)<.243+w/2
    ? .933 : support.height
}
export function onSurface(s:Surface,item:Item,p:Placement,x:number,z:number) {
  const [w,d]=footprint(item,p.rotation)
  if(w>s.right-s.left+1e-6 || d>s.front-s.back+1e-6) return
  return {...p,x:snap(x,s.left+w/2,s.right-w/2),z:snap(z,s.back+d/2,s.front-d/2)}
}

export function nextSurface(home:HomeState,item:Item,p:Placement) {
  const tops=surfaces(home)
  const [w,d]=footprint(item,p.rotation)
  const current=tops.find(s=>contains(s,p,w,d))
  const targets=tops.flatMap(s=>{
    const centers=s===kitchen[1] ? [1.2,1.82] : [(s.front+s.back)/2]
    return centers.map(z=>({s,spot:onSurface(s,item,p,(s.left+s.right)/2,z)})).filter(t=>t.spot)
  })
  const index=targets.findIndex(({s,spot})=>s===current &&
    (s!==kitchen[1] || (spot!.z<1.53)===(p.z<1.53)))
  return targets[index+1]?.spot ?? vacantFloor(home,item,p)
}

export function fits(home:HomeState, draft:Placement) {
  const item = home.items.find(i=>i.id===draft.itemId)
  if (!item) return false
  const [w,d] = footprint(item,draft.rotation)
  const left = draft.x-w/2
  const back = draft.z-d/2
  if (left < studio.kitchenEdge-1e-6 && !(portable(item.id) && kitchen.some(s=>contains(s,draft,w,d)))) return false
  if (left < studio.bathRight-1e-6 && back < studio.bathFront-1e-6) return false
  return !home.furniture.some(other=>{
    if (samePiece(draft,other) || layer(other.itemId)!==layer(item.id)) return false
    const model = home.items.find(i=>i.id===other.itemId)!
    const [ow,od] = footprint(model,other.rotation)
    const support=portable(item.id) && topOf(home,other)
    if(support && contains(support,draft,w,d)) return false
    const movingTop=portable(model.id) && topOf(home,draft)
    if(movingTop && contains(movingTop,other,ow,od)) return false
    return Math.abs(other.x-draft.x)<(ow+w)/2-1e-6 && Math.abs(other.z-draft.z)<(od+d)/2-1e-6
  })
}

export function position(item:Item, draft:Placement, x:number, z:number):Placement {
  if (draft.itemId==='wall-print') {
    if (3.5-x < 2.5-z) return {...draft,x:3.46,z:snap(z,-2.14,2.14),rotation:270}
    return {...draft,x:snap(x,-1.25,3.14),z:2.46,rotation:180}
  }
  const [w,d] = footprint(item,draft.rotation)
  return {...draft,x:snap(x,studio.kitchenEdge+w/2,(studio.width-w)/2),
    z:snap(z,(d-studio.depth)/2,(studio.depth-d)/2)}
}

export function initialPlacement(home:HomeState, piece:OwnedItem) {
  const current = home.furniture.find(p=>samePiece(piece,p))
  if (current) return current
  const item = home.items.find(i=>i.id===piece.itemId)!
  const draft = {...piece,x:0,z:0,rotation:0}
  return vacantFloor(home,item,draft)
}

function vacantFloor(home:HomeState,item:Item,draft:Placement) {
  const center = position(item,draft,0,0)
  if (!supportingSurface(home,center) && fits(home,center)) return center
  for (let z=-studio.depth/2-gridStep/2;z<=studio.depth/2+gridStep;z+=gridStep) {
    for (let x=studio.kitchenEdge;x<=studio.width/2+gridStep;x+=gridStep) {
      const candidate = position(item,draft,x,z)
      if (!supportingSurface(home,candidate) && fits(home,candidate)) return candidate
    }
  }
  return center
}
