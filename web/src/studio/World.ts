import * as T from 'three'
import {wetDirt} from './WetDirt'
import {dryDirt} from './DryDirt'
import {zoneTasks,zones,dirtLevel} from './zones'
import {createApartment} from './Apartment'
import {createFurniture} from './Furniture'
import {pickZone} from './picking'
import type {Zone} from './zones'
import {fits, footprint, position, samePiece, gridStep, studio, surfaces, elevation, portable, onSurface} from './layout'
import type {HomeState, Placement} from '../api'

function dispose(root:T.Object3D) {
  root.traverse(node=>{
    if (!(node instanceof T.Mesh || node instanceof T.Line)) return
    node.geometry.dispose()
    for (const material of [node.material].flat()) {
      material.map?.dispose()
      material.dispose()
    }
  })
}

function createGrid() {
  const grid=new T.Group()
  const minor:number[]=[], major:number[]=[]
  const right=studio.width/2, front=studio.depth/2
  for(let i=Math.ceil(studio.kitchenEdge/gridStep);i<=Math.floor(right/gridStep);i++) {
    const x=i*gridStep
    const back=x<studio.bathRight ? studio.bathFront : -front
    const lines=i%5===0 ? major : minor
    lines.push(x,0,back,x,0,front)
  }
  for(let i=-Math.floor(front/gridStep);i<=Math.floor(front/gridStep);i++) {
    const z=i*gridStep
    const left=z<studio.bathFront ? studio.bathRight : studio.kitchenEdge
    const lines=i%5===0 ? major : minor
    lines.push(left,0,z,right,0,z)
  }
  for(const [points,opacity] of [[minor,.24],[major,.46]] as const) {
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
    grid.add(new T.LineSegments(geometry,new T.LineBasicMaterial({
      color:0x506447,transparent:true,opacity,depthWrite:false,
    })))
  }
  grid.position.y=.008
  grid.visible=false
  return grid
}

function illuminate(scene:T.Scene) {
  scene.add(new T.HemisphereLight(0xfffaf0,0xf2d5bf,1.8))
  const sun=new T.DirectionalLight(0xfff0d7,2)
  sun.position.set(4,8,-3)
  sun.castShadow=true
  sun.shadow.mapSize.set(1536,1536)
  Object.assign(sun.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.1,far:24})
  sun.shadow.normalBias=.018
  sun.shadow.bias=-.0002
  sun.shadow.radius=3
  scene.add(sun)
  const fill=new T.DirectionalLight(0xfff8ef,.62)
  fill.position.set(3,4,5)
  scene.add(fill)
  return sun
}

export function startWorld(canvas:HTMLCanvasElement, home:HomeState, select:(p:Placement)=>void, controls:()=>HTMLDivElement|null, onZone:(zone:Zone)=>void) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true})
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
  renderer.shadowMap.enabled=true
  // Ambient frames change light intensity only. Rebuild shadows on scene edits.
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,80)
  const apartment=createApartment()
  scene.add(apartment.root)
  const sun=illuminate(scene)
  const models=new Map<string,T.Group>()
  const pieces=new T.Group()
  const dirt=new T.Group()
  scene.add(pieces,dirt)
  let dirtKey=''
  function refreshDirt(now:number) {
    const groups=zoneTasks(home)
    const levels=zones.map(zone=>dirtLevel(groups[zone],now))
    const key=JSON.stringify([levels,home.furniture])
    if(key!==dirtKey) {
      dispose(dirt)
      dirt.clear()
      zones.forEach((zone,i)=>{
        const level=levels[i]
        if(!level) return
        const group=zone==='kitchen'||zone==='bathroom'?wetDirt(zone,level):dryDirt(zone,level,home)
        group.userData.zone=zone
        dirt.add(group)
      })
      dirtKey=key
    }
    const mirror=dirt.getObjectByName('wall-north')
    if(mirror) mirror.visible=quadrant===0 || quadrant===1
  }
  const marker=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({transparent:true,opacity:.58,depthWrite:false}))
  marker.rotation.x=-Math.PI/2
  const grid=createGrid()
  scene.add(marker,grid)
  let draft:Placement|null=null
  let locked=false
  let quadrant=0, zoom=1, scale=1
  const focus=new T.Vector3(0,.98,0)
  const pan=new T.Vector3()
  const ray=new T.Raycaster()
  const floor=new T.Plane(new T.Vector3(0,1,0),0)
  const selectionBounds=new T.Box3()
  function alignControls() {
    const group=controls()
    if(!draft || !group) return
    const width=canvas.clientWidth, height=canvas.clientHeight
    const projection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const bounds=selectionBounds.clone().applyMatrix4(projection)
    const center=bounds.getCenter(new T.Vector3())
    const size=bounds.getSize(new T.Vector3())
    const cx=(center.x+1)*width/2, cy=(1-center.y)*height/2
    const bar=canvas.parentElement!.querySelector<HTMLElement>('.camera-controls')!
    const horizontal=bar.offsetWidth>bar.offsetHeight
    const topLimit=horizontal ? bar.offsetTop+bar.offsetHeight+6 : 10
    const boxHeight=Math.min(height-topLimit-26,Math.max(116,size.y*height/2+60))
    const top=T.MathUtils.clamp(cy-boxHeight/2,topLimit,height-boxHeight-26)
    const rightLimit=!horizontal && top+boxHeight>bar.offsetTop-6 ? bar.offsetLeft-6 : width-10
    const boxWidth=Math.min(rightLimit-10,Math.max(122,size.x*width/2+64))
    const left=T.MathUtils.clamp(cx-boxWidth/2,10,rightLimit-boxWidth)
    Object.assign(group.style,{left:left+'px',top:top+'px',width:boxWidth+'px',height:boxHeight+'px',visibility:'visible'})
  }

  let frame=0
  function render() {
    renderer.shadowMap.needsUpdate=true
    scheduleFrame()
  }
  function scheduleFrame() {
    if (frame) return
    frame=requestAnimationFrame(()=>{
      frame=0
      alignControls()
      renderer.render(scene,camera)
    })
  }
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let ambientTimer=0, elapsed=0, lastTick=0
  function animate() {
    window.clearTimeout(ambientTimer)
    if(document.hidden || reduced.matches || draft) {
      lastTick=0
      return
    }
    const now=performance.now()
    if(lastTick) elapsed+=(now-lastTick)/1000
    lastTick=now
    sun.intensity=apartment.daylight(elapsed)
    for(const group of dirt.children) group.userData.animate?.(elapsed)
    scheduleFrame()
    ambientTimer=window.setTimeout(animate,80)
  }
  reduced.addEventListener('change',animate)
  document.addEventListener('visibilitychange',animate)
  function view() {
    const width=canvas.clientWidth, height=canvas.clientHeight
    if(!width || !height) return
    const angle=Math.PI/4-quadrant*Math.PI/2
    const target=focus.clone().add(pan)
    camera.position.set(Math.sin(angle)*14,13,Math.cos(angle)*14).add(target)
    camera.lookAt(target)
    scale=Math.min(width/10.65,Math.max(1,height-102)/9.55)*zoom
    camera.right=width/(2*scale)
    camera.left=-camera.right
    camera.top=height/(2*scale)
    camera.bottom=-camera.top
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    apartment.face(quadrant)
    render()
  }
  const resize=new ResizeObserver(()=>{
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
    view()
  })
  resize.observe(canvas)

  function update(next:HomeState, editing:Placement|null, busy:boolean, now=Date.now()) {
    if (editing?.itemId==='wall-print' && !draft) {
      quadrant=2
      pan.set(0,0,0)
      view()
    }
    home=next
    draft=editing
    refreshDirt(now)
    animate()
    locked=busy
    pieces.clear()
    marker.visible=!!draft
    grid.visible=!!draft
    const placed=home.furniture.filter(p=>!draft || !samePiece(p,draft))
    if (draft) placed.push(draft)
    const preview={...home,furniture:placed}
    for (const p of placed) {
      let model=models.get(p.itemId)
      if(!model) {
        model=createFurniture(p.itemId)
        models.set(p.itemId,model)
      }
      const object=model.clone()
      object.userData.placement=p
      const wall=p.itemId==='wall-print'
      const height=elevation(preview,p)
      object.position.set(p.x,wall?1.12:height+.006,p.z)
      object.rotation.y=T.MathUtils.degToRad(p.rotation)
      if(wall && p!==draft) object.visible=p.rotation===270 ? [1,2].includes(quadrant) : [2,3].includes(quadrant)
      pieces.add(object)
      if(p===draft) {
        const item=home.items.find(i=>i.id===p.itemId)!
        const [w,d]=footprint(item,p.rotation)
        selectionBounds.setFromObject(object)
        marker.scale.set(w+.14,d+.14,1)
        marker.position.set(p.x,height+.038,p.z)
        marker.material.color.set(fits(home,p)?0x72bc83:0xde5948)
      }
    }
    render()
  }
  function rotate(reset=false) {
    quadrant=reset?0:(quadrant+1)%4
    pan.set(0,0,0)
    if(reset) zoom=1
    view()
    update(home,draft,locked)
  }
  function zoomBy(factor:number) {
    zoom=T.MathUtils.clamp(zoom*factor,.65,3.8)
    view()
  }
  function point(event:PointerEvent) {
    const rect=canvas.getBoundingClientRect()
    return new T.Vector2(event.clientX-rect.left,event.clientY-rect.top)
  }
  function cast(p:T.Vector2) {
    ray.setFromCamera(new T.Vector2(2*p.x/canvas.clientWidth-1,1-2*p.y/canvas.clientHeight),camera)
    return ray.ray.intersectPlane(floor,new T.Vector3())!
  }
  const pointers=new Map<number,T.Vector2>()
  let origin=new T.Vector2()
  let dragging=false
  let pinch=false
  let pendingZone:Zone|undefined
  function clickZone() {
    // Open after the native click so it cannot land on the new backdrop.
    if(pendingZone && !draft && !locked) onZone(pendingZone)
    pendingZone=undefined
  }
  let canTap=false
  let pressedAt=0
  const longPressMs=420
  let timer=0
  const grip=new T.Vector3()
  function setGrip(piece:Placement,hit:T.Vector3) {
    const offset=elevation(home,piece)/ray.ray.direction.y
    grip.set(piece.x-hit.x-offset*ray.ray.direction.x,0,piece.z-hit.z-offset*ray.ray.direction.z)
  }
  function down(event:PointerEvent) {
    if(event.button!==0) return
    canvas.setPointerCapture(event.pointerId)
    pendingZone=undefined
    origin=point(event)
    pointers.set(event.pointerId,origin)
    window.clearTimeout(timer)
    pinch=pointers.size>1
    canTap=!pinch && !draft && !locked
    pressedAt=event.timeStamp
    if(pinch) return
    const hit=cast(origin)
    const picked=ray.intersectObjects(pieces.children.filter(p=>p.visible),true)[0]?.object.parent?.userData.placement as Placement|undefined
    dragging=!!draft && !locked
    grip.set(0,0,0)
    if(dragging && draft && picked && samePiece(picked,draft)) setGrip(draft,hit)
    if(!draft && picked && !locked) {
      timer=window.setTimeout(()=>{
        canTap=false
        dragging=true
        setGrip(picked,hit)
        select(picked)
      },longPressMs)
    }
  }
  function place(p:T.Vector2) {
    if (!draft || locked) return
    const pos=cast(p).add(grip)
    const item=home.items.find(i=>i.id===draft!.itemId)!
    let next:Placement
    if (item.slot==='wall') {
      // Project the pointer onto the wall at the picture's centre instead of the floor.
      const center=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-1.58),new T.Vector3())!
      next=position(item,draft,center.x,center.z)
    } else {
      next=position(item,draft,pos.x,pos.z)
      if(portable(item.id)) {
        // Project the grabbed base onto each top, testing the highest first.
        for(const s of surfaces(home).sort((a,b)=>b.height-a.height)) {
          const hit=pos.clone().addScaledVector(ray.ray.direction,s.height/ray.ray.direction.y)
          if(hit.x<s.left || hit.x>s.right || hit.z<s.back || hit.z>s.front) continue
          const snapped=onSurface(s,item,draft,hit.x,hit.z)
          if(snapped) { next=snapped; break }
        }
      }
    }
    if (next.x!==draft.x || next.z!==draft.z || next.rotation!==draft.rotation) select(next)
  }
  function move(event:PointerEvent) {
    const prev=pointers.get(event.pointerId)
    if(!prev) return
    const next=point(event)
    pointers.set(event.pointerId,next)
    if(next.distanceTo(origin)>5) {
      canTap=false
      window.clearTimeout(timer)
    }
    // Touch jitter while tapping should not move the camera or the long-press grip.
    if(canTap) return
    if(pinch) {
      const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)?.[1]
      if(other) zoomBy(next.distanceTo(other)/Math.max(1,prev.distanceTo(other)))
    } else if(dragging) place(next)
    else {
      const delta=cast(prev).sub(cast(next))
      pan.add(delta).clampLength(0,4)
      view()
    }
  }
  function end(event:PointerEvent) {
    if (!pointers.delete(event.pointerId)) return
    window.clearTimeout(timer)
    if(event.type==='pointerup' && canTap && !draft && !locked && !dragging && !pinch &&
      event.timeStamp-pressedAt<longPressMs && point(event).distanceTo(origin)<=5) {
      cast(point(event))
      pendingZone=pickZone(ray,scene,home)
    }
    canTap=false
    if(event.type==='pointerup' && dragging && !pinch && (draft?.itemId!=='wall-print' || point(event).distanceTo(origin)>4)) place(point(event))
    if(!pointers.size) pinch=dragging=false
  }
  function wheel(event:WheelEvent) {
    event.preventDefault()
    canTap=false
    window.clearTimeout(timer)
    zoomBy(Math.exp(-event.deltaY*.0015))
  }
  function suppressMenu(event:Event) {
    event.preventDefault()
  }
  canvas.addEventListener('contextmenu',suppressMenu)
  canvas.addEventListener('click',clickZone)
  canvas.addEventListener('pointerdown',down)
  canvas.addEventListener('pointermove',move)
  canvas.addEventListener('pointerup',end)
  canvas.addEventListener('pointercancel',end)
  canvas.addEventListener('lostpointercapture',end)
  canvas.addEventListener('wheel',wheel,{passive:false})
  function destroy() {
    window.clearTimeout(ambientTimer)
    reduced.removeEventListener('change',animate)
    document.removeEventListener('visibilitychange',animate)
    cancelAnimationFrame(frame)
    window.clearTimeout(timer)
    resize.disconnect()
    canvas.removeEventListener('contextmenu',suppressMenu)
    canvas.removeEventListener('click',clickZone)
    canvas.removeEventListener('pointerdown',down)
    canvas.removeEventListener('pointermove',move)
    canvas.removeEventListener('pointerup',end)
    canvas.removeEventListener('pointercancel',end)
    canvas.removeEventListener('lostpointercapture',end)
    canvas.removeEventListener('wheel',wheel)
    pieces.clear()
    models.forEach(dispose)
    dispose(scene)
    sun.shadow.dispose()
    renderer.dispose()
  }
  return {update,rotate,zoomBy,destroy}
}

export function thumbnails(ids:string[]) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
  renderer.setSize(300,200)
  const scene=new T.Scene()
  illuminate(scene)
  const camera=new T.OrthographicCamera(-1.5,1.5,1,-1,.01,40)
  const images:Record<string,string>={}
  for(const id of ids) {
    const model=createFurniture(id)
    scene.add(model)
    const bounds=new T.Box3().setFromObject(model)
    const center=bounds.getCenter(new T.Vector3())
    const size=bounds.getSize(new T.Vector3())
    camera.position.set(3,3,5).add(center)
    camera.lookAt(center)
    camera.zoom=1.65/Math.max(size.y+.46*size.z+.26*size.x,.72*size.x+.46*size.z,.1)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
    images[id]=renderer.domElement.toDataURL()
    scene.remove(model)
    dispose(model)
  }
  renderer.dispose()
  renderer.forceContextLoss()
  return images
}
