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

export function fits(home:HomeState, draft:Placement) {
  const item = home.items.find(i=>i.id===draft.itemId)
  if (!item) return false
  const [w,d] = footprint(item,draft.rotation)
  const left = draft.x-w/2
  const back = draft.z-d/2
  if (left < studio.kitchenEdge-1e-6 || (left < studio.bathRight-1e-6 && back < studio.bathFront-1e-6)) return false
  return !home.furniture.some(other=>{
    if (samePiece(draft,other) || layer(other.itemId)!==layer(item.id)) return false
    const model = home.items.find(i=>i.id===other.itemId)!
    const [ow,od] = footprint(model,other.rotation)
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
  const center = position(item,draft,0,0)
  if (fits(home,center)) return center
  for (let z=-studio.depth/2-gridStep/2;z<=studio.depth/2+gridStep;z+=gridStep) {
    for (let x=studio.kitchenEdge;x<=studio.width/2+gridStep;x+=gridStep) {
      const candidate = position(item,draft,x,z)
      if (fits(home,candidate)) return candidate
    }
  }
  return center
}
