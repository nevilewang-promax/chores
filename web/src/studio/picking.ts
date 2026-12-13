import type {Object3D, Raycaster} from 'three'
import type {HomeState, Placement} from '../api'
import {supportingSurface} from './layout'
import {floorZone, type Zone} from './zones'

function furnitureZone(home:HomeState,p:Placement):Zone {
  switch(p.itemId) {
    case 'bed': return 'bedroom'
    case 'dining-table':
    case 'chair': return 'dining'
    case 'sofa': return 'living'
  }
  const top=supportingSurface(home,p)
  if(top && home.furniture.some(piece=>piece.itemId==='dining-table' &&
    piece.x>top.left && piece.x<top.right && piece.z>top.back && piece.z<top.front)) return 'dining'
  return floorZone(p.x,p.z)
}

// Three's raycaster includes hidden walls, hidden pictures and their descendants.
// Only test visible meshes so that a cutaway never masks the room behind it.
export function pickZone(ray:Raycaster,scene:Object3D,home:HomeState):Zone|undefined {
  const meshes:Object3D[]=[]
  scene.traverseVisible(node=>{
    if(node.type==='Mesh') meshes.push(node)
  })
  const hit=ray.intersectObjects(meshes,false)[0]
  if(!hit || hit.point.y<-.32) return // transparent ground shadow
  for(let node:Object3D|null=hit.object;node;node=node.parent) {
    if(node.userData.zone) return node.userData.zone
    if(node.userData.placement) return furnitureZone(home,node.userData.placement)
  }
  switch(hit.object.name) {
    case 'kitchen':
    case 'cupboards': return 'kitchen'
    case 'bathroom':
    case 'vanity':
    case 'shower':
    case 'shower-glass': return 'bathroom'
  }
  const {x,y,z}=hit.point
  // Include the window frames and the side-facing door in the extensions.
  if(z>2.65 || (z>=2.5 && x>=-2.9 && x<=-1.17)) return 'entry'
  if(z< -2.65 || (z<=-2.3 && x>=-1.25 && x<=3 && y>.03)) return 'balcony'
  return floorZone(x,z)
}
