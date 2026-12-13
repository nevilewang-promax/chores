import * as T from 'three'
import type {HomeState, Placement} from '../api'
import {footprint} from './layout'

type Interior = 'bedroom'|'living'|'dining'
type Zone = Interior|'entry'|'balcony'
type Paint = CanvasRenderingContext2D

// Draw in centimetres, with the origin at the centre of each surface.
function patch(width:number, depth:number, paint:(ctx:Paint)=>void, rumpled=false) {
  const canvas=document.createElement('canvas')
  canvas.width=Math.ceil(width*192)
  canvas.height=Math.ceil(depth*192)
  const ctx=canvas.getContext('2d')!
  ctx.translate(canvas.width/2,canvas.height/2)
  ctx.scale(canvas.width/(width*100),canvas.height/(depth*100))
  paint(ctx)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(width,depth,rumpled?28:1,rumpled?24:1),
    new T.MeshStandardMaterial({map,transparent:true,alphaTest:.04,depthWrite:false,roughness:1}))
  if(rumpled) {
    const points=mesh.geometry.attributes.position
    for(let i=0;i<points.count;i++) {
      const x=points.getX(i), y=points.getY(i)
      const fold=.5+.5*Math.cos(45*x+3*Math.sin(16*y))
      points.setZ(i,(.018+.016*fold)*Math.exp(-14*(x*x+y*y)))
    }
    mesh.geometry.computeVertexNormals()
  }
  mesh.rotation.x=-Math.PI/2
  mesh.receiveShadow=true
  return mesh
}

function oval(c:Paint,x:number,z:number,rx:number,rz:number,color:string,angle=0) {
  c.fillStyle=color
  c.beginPath()
  c.ellipse(x,z,rx,rz,angle,0,Math.PI*2)
  c.fill()
}

function shoePrints(c:Paint,level:number) {
  const steps=[[-47,9,1.3],[-25,-9,.95],[1,1,.62],[22,-23,.15],[26,-49,-.22],[-2,-40,-.35]]
  for(const [x,z,angle] of steps.slice(0,level*2)) {
    c.save()
    c.translate(x,z)
    c.rotate(angle)
    oval(c,0,-6,7,10,'#68442870')
    oval(c,0,10,5.4,6,'#60402777')
    for(let j=0;j<7;j++) {
      const row=j<5?j*3-12:j*3-8
      c.strokeStyle='#563a24c9'
      c.lineWidth=2
      c.beginPath()
      c.moveTo(-5,row)
      c.lineTo(0,row+2)
      c.lineTo(5,row)
      c.stroke()
    }
    for(let j=0;j<12;j++) oval(c,10*Math.sin(7*j+x),17*Math.cos(3*j+z),.8+j%3*.45,1,'#735234a0')
    c.restore()
  }
}

function leaves(c:Paint,level:number) {
  for(let i=0;i<level*9;i++) {
    c.save()
    c.translate((i*137+59)%350-175,Math.sin(i*9.8)*37)
    c.rotate(i*2.35)
    c.scale(.8+i%4*.12,1)
    c.shadowColor='#492c20a0'
    c.shadowOffsetY=3
    c.shadowBlur=3
    c.fillStyle=['#a04720','#a16b20','#87702f','#76371c'][i%4]
    c.beginPath()
    c.moveTo(0,-11)
    c.quadraticCurveTo(-13,0,0,8)
    c.quadraticCurveTo(10,4,0,-11)
    c.fill()
    c.shadowColor='transparent'
    c.strokeStyle='#57341e'
    c.lineWidth=1
    c.beginPath()
    c.moveTo(0,-7)
    c.quadraticCurveTo(-2,1,1,12)
    c.stroke()
    c.restore()
  }
}

function laundry(c:Paint,level:number) {
  for(let i=0;i<level;i++) {
    c.save()
    c.translate([0,17,-16][i],[0,-8,8][i])
    c.rotate([-.28,.9,-1.2][i])
    c.shadowColor='#3c2f2a99'
    c.shadowOffsetY=4
    c.shadowBlur=5
    c.fillStyle=['#537b98','#ad5142','#53616c'][i]
    c.fill(new Path2D('M-7 -19 Q0 -11 7 -19 L15 -16 24 -7 17 0 12 -5 14 7 11 13 14 19 Q0 16 -14 20 L-12 5 -14 -5 -18 -1 -24 -8 -15 -17 Z'))
    c.shadowColor='transparent'
    c.strokeStyle='#f8edd5'
    c.lineWidth=2
    c.beginPath()
    c.arc(0,-20,8,.2,Math.PI-.2)
    c.stroke()
    for(let j=0;j<3;j++) c.fillRect(-11,1+j*4,22,1.3)
    c.restore()
  }
}

function residue(c:Paint,level:number,dining:boolean) {
  for(let i=0;i<level;i++) {
    const x=[-7,13,3][i], z=[6,-8,-12][i]
    if(dining) {
      c.strokeStyle='#593014bf'
      c.lineWidth=1.6
      c.beginPath()
      c.arc(x,z,7,i+1,i+6.6)
      c.stroke()
      oval(c,x+3,z,9,6,'#92442052',i)
    } else {
      const dust=c.createRadialGradient(x,z,0,x,z,15)
      dust.addColorStop(0,'#615348ad')
      dust.addColorStop(1,'#62594b00')
      c.fillStyle=dust
      c.fillRect(x-15,z-15,30,30)
      c.fillStyle='#efe9dd'
      c.save()
      c.translate(x,z)
      c.rotate(i+.4)
      c.fillRect(-5,-4,10,8)
      c.fillStyle='#aa9e89'
      c.fill(new Path2D('M-5 -4 L3 0 -1 4 Z'))
      c.restore()
    }
    for(let j=0;j<14;j++) {
      const a=i*19+j*8.6
      oval(c,x+Math.sin(a)*(j+3),z+Math.cos(a)*12,1+j%3*.7,1,
        dining ? (j%2?'#994017':'#62351f') : '#49372bba',a)
    }
  }
}

// Furniture takes precedence over the empty-room layout. Search the bare
// floor in the relevant zone when the furniture is missing or the table is full.
function locate(zone:Interior, home:HomeState) {
  const model={bedroom:'bed',living:'sofa',dining:'dining-table'}[zone]
  const anchor=home.furniture.find(p=>p.itemId===model)
  const obstacles=home.furniture.filter(p=>p.itemId!=='wall-print').map(p=>{
    const item=home.items.find(item=>item.id===p.itemId)!
    const [w,d]=footprint(item,p.rotation)
    return {p,w,d}
  })
  const free=(x:number,z:number,r:number,ignore?:Placement)=>!obstacles.some(({p,w,d})=>
    p!==ignore && Math.abs(x-p.x)<w/2+r && Math.abs(z-p.z)<d/2+r)
  if(anchor) {
    const angle=T.MathUtils.degToRad(anchor.rotation)
    const at=(u:number,v:number,y:number,size:number)=>({
      x:anchor.x+u*Math.cos(angle)+v*Math.sin(angle),
      z:anchor.z+v*Math.cos(angle)-u*Math.sin(angle),y,size,
    })
    if(zone==='bedroom') return at(.13,.04,.652,.86)
    if(zone==='living') return {...at(.1,.175,.508,.68),angle}
    for(const u of [-.32,.32,0]) {
      const spot=at(u,0,.778,.62)
      if(free(spot.x,spot.z,.31,anchor)) return spot
    }
  }
  const [left,right,back,front]={bedroom:[1.15,3.43,-2.4,2.4],living:[-.55,1.15,-2.4,2.4],dining:[-2.35,-.55,-.4,2.4]}[zone]
  for(const size of [.88,.58,.36]) {
    const r=size/2
    for(let j=0;j<24;j++) {
      const z=(front+back)/2+Math.ceil(j/2)*(j%2?-.2:.2)
      if(z<back+r || z>front-r) continue
      for(const offset of [0,.28,-.28,.56,-.56,.84,-.84]) {
        const x=(left+right)/2+offset
        if(x<left+r || x>right-r) continue
        if(free(x,z,r)) return {x,z,y:.006,size}
        const rug=obstacles.find(({p,w,d})=>
          (p.itemId==='rug'||p.itemId==='welcome-mat') &&
          Math.abs(x-p.x)+r<w/2 && Math.abs(z-p.z)+r<d/2)
        if(rug && free(x,z,r,rug.p)) return {x,z,y:.04,size}
      }
    }
  }
}

export function dryDirt(zone:Zone,level:number,home:HomeState):T.Group {
  const root=new T.Group()
  if(level<=0) return root
  if(zone==='entry') {
    root.position.set(-2.03,.024,3.21)
    root.add(patch(1.34,1.34,c=>shoePrints(c,level)))
  } else if(zone==='balcony') {
    root.position.set(.9,.019,-3.29)
    root.add(patch(3.92,1.12,c=>leaves(c,level)))
  } else {
    const spot=locate(zone,home)
    if(!spot) return root
    root.position.set(spot.x,spot.y,spot.z)
    root.scale.setScalar(spot.size/.88)
    if('angle' in spot) {
      root.rotation.y=spot.angle
      root.scale.z*=.66
    }
    root.add(patch(.88,.88,c=>zone==='bedroom'?laundry(c,level):residue(c,level,zone==='dining'),zone==='bedroom'))
  }
  return root
}
