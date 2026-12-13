import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Keep droplets in place when the room state refreshes or the level rises.
function residue(parent:T.Group, kind:'mirror'|'glass'|'floor'|'grease', level:number,
                 width:number,height:number,x:number,y:number,z:number) {
  const glass=kind==='glass' || kind==='mirror'
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')!
  let seed=531
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  if(kind==='mirror') {
    ctx.beginPath()
    ctx.arc(128,128,126,0,Math.PI*2)
    ctx.clip()
  }
  for(let i=0;i<level;i++) {
    const cx=[166,64,126][i], cy=[162,120,67][i]
    // Dried wipe marks, with little arcs of interrupted residue.
    ctx.lineCap='round'
    for(let j=0;j<13;j++) {
      ctx.beginPath()
      ctx.strokeStyle=glass ? '#76634936' : '#79401338'
      ctx.lineWidth=2+rand()*7
      ctx.arc(cx,cy+35,32+j*2,3.2+rand(),5+rand())
      ctx.stroke()
    }
    for(let j=0;j<32;j++) {
      const u=cx+(rand()-.5)*144, v=cy+(rand()-.5)*130, r=1+rand()**3*12
      ctx.beginPath()
      ctx.ellipse(u,v,r,r*(glass?1.18:.82),rand()*2,0,Math.PI*2)
      ctx.fillStyle=glass ? '#68553276' : '#80401e99'
      ctx.fill()
      ctx.strokeStyle=glass ? '#fff5dcca' : '#5c351982'
      ctx.lineWidth=1+r*.22
      ctx.stroke()
      if(glass && j%6===0) {
        ctx.beginPath()
        ctx.moveTo(u,v)
        ctx.lineTo(u,v+rand()*54)
        ctx.strokeStyle='#ede6ceb0'
        ctx.stroke()
      }
    }
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const patch=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,side:T.DoubleSide,
  }))
  patch.position.set(x,y,z)
  if(!glass) patch.rotation.x=-Math.PI/2
  if(kind==='glass') patch.rotation.y=Math.PI/2
  parent.add(patch)
}

function bathroom(root:T.Group,level:number) {
  root.position.set(-3.5,0,-2.5)
  const vanity=new T.Group()
  vanity.name='wall-north'
  root.add(vanity)
  residue(vanity,'mirror',level,.623,.623,1.46,1.514,.103)
  residue(root,'floor',level,.94,1.14,1.39,.047,1.28)
  if(level>=2) residue(root,'glass',level-1,.88,1.62,.952,1,.5)
  if(level===3) residue(root,'floor',2,.82,.83,.49,.123,.49)
}

function kitchen(root:T.Group,level:number) {
  // Match Fixtures.kitchen: local X runs along the counter and Z faces into the room.
  root.position.set(-3.5,0,1.05)
  root.rotation.y=Math.PI/2
  const parts:T.BufferGeometry[]=[]
  function add(shape:T.BufferGeometry,color:number,x:number,y:number,z:number,tilt=0) {
    const geo=shape.index ? shape.toNonIndexed() : shape
    geo.rotateZ(tilt).translate(x,y,z)
    const rgb=new T.Color(color)
    const colors=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3)
    for(let i=0;i<colors.count;i++) colors.setXYZ(i,rgb.r,rgb.g,rgb.b)
    geo.setAttribute('color',colors)
    parts.push(geo)
  }
  function dish(x:number,y:number,z:number,r:number,h:number,tilt:number,color:number) {
    const profile=[[0,0],[.57,0],[.84,.39],[1,1],[.92,1],[.77,.57],[.52,.23],[0,.23]]
    add(new T.LatheGeometry(profile.map(([u,v])=>new T.Vector2(u*r,v*h)),24),color,x,y,z,tilt)
    // Sauce and crumbs lie on the inside of the tilted ceramic.
    for(const [u,v,size,tint] of [[0,0,.49,0x964221],[-.22,.21,.17,0xe29b49],[.23,-.19,.13,0x687533]]) {
      const rise=h*.24+(u===0?0:.005)
      const crumb=new T.SphereGeometry(1,10,6).scale(size*r,.006,size*r*.79)
      add(crumb,tint,x+u*r*Math.cos(tilt)-rise*Math.sin(tilt),y+u*r*Math.sin(tilt)+rise*Math.cos(tilt),z+v*r,tilt)
    }
  }
  dish(.346,.937,.421,.139,.043,0,0xfff3d9)
  residue(root,'grease',level,.24,.31,.557,.934,.402)
  if(level>=2) {
    dish(.357,.963,.417,.14,.044,.055,0x629992)
    dish(.548,1.072,.403,.148,.044,-1.13,0xffe6c6)
    residue(root,'grease',level-1,.54,.52,-.155,.914,.36)
  }
  if(level===3) {
    dish(.34,.992,.429,.136,.045,-.06,0xf5c680)
    dish(.252,.94,.212,.096,.088,.05,0x74939b)
    residue(root,'grease',2,.54,.44,-.77,.935,.354)
  }
  const top=.967+(level-1)*.029
  dish(.327,top,.453,.115,.098,.08,0xfff7e6)
  for(const side of [-1,1]) {
    add(new T.CylinderGeometry(.009,.005,.298,8),0x6a3721,.384,top+.137,.46+side*.021,-.51+side*.08)
  }
  const stack=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.46}))
  stack.castShadow=stack.receiveShadow=true
  root.add(stack)
  if(level===3) {
    const flies=[0,1].map(()=>{
      const fly=new T.Mesh(new T.SphereGeometry(.02,8,6),new T.MeshBasicMaterial({color:0x372c23}))
      fly.scale.set(1.38,.8,1)
      root.add(fly)
      return fly
    })
    root.userData.animate=(seconds:number)=>flies.forEach((fly,i)=>{
      const t=seconds*(3+i)+i*2
      fly.position.set(.35+.21*Math.sin(t),1.31+.054*Math.sin(t*2.7),.472+.11*Math.cos(t*1.6))
    })
    root.userData.animate(0)
  }
}

export function wetDirt(zone:'kitchen'|'bathroom',level:number):T.Group {
  const root=new T.Group()
  if(level>0) (zone==='kitchen'?kitchen:bathroom)(root,Math.min(3,level))
  return root
}
