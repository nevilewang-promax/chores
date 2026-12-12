import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {createFixtures} from './Fixtures'
import {studio} from './layout'

function painted(width:number,height:number,draw:(ctx:CanvasRenderingContext2D)=>void) {
  const canvas = document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  draw(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

function oak() {
  return painted(1792,1280,ctx=>{
    let seed=127
    const random=()=> (seed=seed*16807%2147483647)/2147483647
    ctx.fillStyle='#be9875'
    ctx.fillRect(0,0,1792,1280)
    for (let y=0;y<1280;y+=64) {
      for (let x=-Math.floor(random()*460);x<1792;x+=460) {
        ctx.fillStyle=`hsl(${30+random()*5} 52% ${73+random()*8}%)`
        ctx.fillRect(x+1,y+1,459,63)
        for(let i=0;i<95;i++) {
          const v=y+random()*64
          ctx.strokeStyle=random()>.4?'#88552012':'#fffbe128'
          ctx.lineWidth=random()*1.7
          ctx.beginPath()
          ctx.moveTo(x,v)
          ctx.bezierCurveTo(x+140,v+random()*6,x+270,v-random()*6,x+460,v)
          ctx.stroke()
        }
      }
    }
    const glow=ctx.createLinearGradient(0,0,0,1280)
    glow.addColorStop(0,'#80533338')
    glow.addColorStop(.14,'#fff5cd10')
    glow.addColorStop(1,'#b67c4622')
    ctx.fillStyle=glow
    ctx.fillRect(0,0,1792,1280)
    ctx.save()
    ctx.transform(1,0,-.52,1,0,0)
    ctx.filter='blur(8px)'
    for(let i=0;i<4;i++) {
      const light=ctx.createLinearGradient(0,60,0,930)
      light.addColorStop(0,'#fffce994')
      light.addColorStop(1,'#fff4cb35')
      ctx.fillStyle=light
      ctx.fillRect(670+245*i,60,224,850)
    }
    ctx.restore()
  })
}

function landscape() {
  return painted(1200,720,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,720)
    sky.addColorStop(0,'#a8cfdc')
    sky.addColorStop(.55,'#fff3d4')
    sky.addColorStop(1,'#b4d2cc')
    ctx.fillStyle=sky
    ctx.fillRect(0,0,1200,720)
    ctx.fillStyle='#fff9dc'
    ctx.beginPath()
    ctx.arc(850,205,64,0,Math.PI*2)
    ctx.fill()
    for (let i=0;i<3;i++) {
      ctx.fillStyle=['#ccd9cf','#b0c9bd','#8bae9e'][i]
      ctx.beginPath()
      for(let x=0;x<=1200;x+=5) ctx.lineTo(x,365+i*56+Math.sin(x*.006+i*4)*49+Math.sin(x*.014+i)*18)
      ctx.lineTo(1200,550)
      ctx.lineTo(0,550)
      ctx.fill()
    }
    for(let i=0;i<100;i++) {
      ctx.fillStyle='#ffffff42'
      ctx.fillRect((i*359)%1200,552+(i*61)%168,20+i%80,2)
    }
    for(let i=0;i<44;i++) {
      const x=(i*271)%1200
      const h=65+Math.cos(i*44)*29+Math.pow(Math.abs(x-600)/600,3)*320
      ctx.fillStyle=i%3===0?'#648d7d':'#7da18c'
      for(let j=0;j<4;j++) {
        const y=735-h+j*h*.18
        const w=h*(.12+j*.026)
        ctx.beginPath()
        ctx.moveTo(x,y)
        ctx.lineTo(x-w,y+h*.5)
        ctx.lineTo(x+w,y+h*.5)
        ctx.fill()
      }
    }
  })
}

export function createApartment() {
  const root=new T.Group()
  const {width:w,depth:d,height:h}=studio
  const fixtures=createFixtures()
  root.add(fixtures)
  const walls=Array.from({length:4},()=>new T.Group())
  const [north,east,south,west]=walls
  root.add(...walls)
  const plaster='#fff6e5', trim='#fcf1d9', wood='#c59769'
  function block(parent:T.Group,color:string,width:number,height:number,depth:number,x:number,y:number,z:number,r=.014) {
    const mesh=new T.Mesh(new RoundedBoxGeometry(width,height,depth,1,r),new T.MeshStandardMaterial({color}))
    mesh.position.set(x,y,z)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  block(root,'#bf9166',w+.32,.26,d+.32,0,-.19,0,.065)
  block(root,'#ebc99c',w+.32,.09,d+.32,0,-.052,0)
  const floor=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshStandardMaterial({map:oak()}))
  floor.rotation.x=-Math.PI/2
  floor.receiveShadow=true
  root.add(floor)
  for(const sign of [-1,1]) {
    block(root,trim,w+.3,.1,.15,0,.04,sign*2.575)
    block(root,trim,.15,.1,d,sign*3.575,.04,0)
  }
  block(west,plaster,.15,h,d+.3,-3.575,h/2,0)
  block(east,plaster,.15,h,d+.3,3.575,h/2,0)
  block(north,plaster,2.4,h,.15,-2.3,h/2,-2.575)
  block(north,plaster,.6,h,.15,3.2,h/2,-2.575)
  block(north,plaster,4,.27,.15,.9,h-.135,-2.575)
  block(north,wood,4.14,.095,.24,.9,.052,-2.54)
  block(north,trim,4.12,.1,.19,.9,2.37,-2.53)
  const view=new T.Mesh(new T.PlaneGeometry(4,2.32),new T.MeshBasicMaterial({map:landscape()}))
  view.position.set(.9,1.22,-2.61)
  north.add(view)
  for(let i=0;i<=4;i++) block(north,trim,.065,2.32,.135,-1.1+i,1.21,-2.52)
  block(north,trim,4,.055,.12,.9,1.94,-2.52)
  block(north,'#b28a5c',4.55,.038,.045,.9,2.46,-2.33)
  for(const side of [-1,1]) {
    for(let fold=0;fold<7;fold++) {
      const curtain=block(north,fold%2?'#e7d4b8':'#f7e8ce',.094,2.36,.1,.9+side*(1.79+.065*fold),1.25,-2.31+.035*(fold%2),.045)
      curtain.rotation.z=side*(fold-3)*.008
    }
  }
  // The door is on the wall revealed when looking back toward the entrance.
  block(south,plaster,w,h,.15,0,h/2,2.575)
  block(south,wood,1.03,2.18,.081,-2.13,1.09,2.46)
  block(south,'#eed0a6',.91,2.1,.09,-2.13,1.05,2.445)
  block(south,'#805634',.14,.05,.1,-1.8,1,2.37)
  block(south,trim,4.95,.13,.05,.99,.065,2.475)
  block(east,trim,.05,.13,d,3.475,.065,0)
  block(north,trim,2.4,.13,.05,-2.3,.065,-2.475)
  const shadow=new T.Mesh(new T.PlaneGeometry(10,8),new T.MeshBasicMaterial({
    transparent:true, depthWrite:false, map:painted(600,480,ctx=>{
      ctx.filter='blur(23px)'
      ctx.fillStyle='#68462965'
      ctx.fillRect(76,80,440,322)
    }),
  }))
  shadow.rotation.x=-Math.PI/2
  shadow.position.y=-.34
  root.add(shadow)
  function face(quadrant:number) {
    walls.forEach((wall,i)=>{wall.visible=i===quadrant || i===(quadrant+3)%4})
    for (const [name,wall] of [['wall-west',west],['wall-north',north]] as const) {
      const hanging=fixtures.getObjectByName(name)
      if(hanging) hanging.visible=wall.visible
    }
  }
  return {root,face}
}
