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
  })
}

function windowLight() {
  return painted(1792,1280,ctx=>{
    ctx.transform(1,0,-.52,1,0,0)
    ctx.filter='blur(8px)'
    for(let i=0;i<4;i++) {
      const light=ctx.createLinearGradient(0,60,0,930)
      light.addColorStop(0,'#fffce994')
      light.addColorStop(1,'#fff4cb35')
      ctx.fillStyle=light
      ctx.fillRect(670+245*i,60,224,850)
    }
  })
}

const clouds=[[185,198,1],[585,217,.82],[987,106,.62]]
function cloudLayer() {
  const map=painted(1200,300,ctx=>{
    ctx.fillStyle='#fffdf3'
    for (const [x,y,size] of clouds) {
      ctx.beginPath()
      for (const [dx,dy,w,h] of [[0,0,144,20],[-56,-12,56,30],[8,-28,62,54],[70,-14,40,28]]) {
        ctx.moveTo(x+(dx+w)*size,y+dy*size)
        ctx.ellipse(x+dx*size,y+dy*size,w*size,h*size,0,0,2*Math.PI)
      }
      ctx.fill()
    }
  })
  map.wrapS=T.RepeatWrapping
  return map
}

// Northern hemisphere, using the device's local calendar.
function currentSeason() {
  const month=new Date().getMonth()
  return month<2 || month===11 ? 'winter' : month<5 ? 'spring' : month<8 ? 'summer' : 'autumn'
}

const palettes={
  spring:['#79c1de','#cef0ed','#fff1d9','#81c9bf','#c1d9c4','#99c998','#74ab73','#519978','#9cbc62'],
  summer:['#358fd1','#85d6f2','#fff7cc','#319db5','#99c8c2','#60ad96','#318272','#175948','#407f49'],
  autumn:['#9e9ac4','#ffb085','#ffdf99','#b97c68','#df9e75','#be6951','#98423a','#843739','#dd762c'],
  winter:['#537ba8','#90b7d5','#e2eaf5','#a5c9e2','#b6cadb','#8faac5','#627f9d','#284960','#426888'],
}

function landscape(season:ReturnType<typeof currentSeason>) {
  const colors=palettes[season]
  return painted(1200,720,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,720)
    sky.addColorStop(0,colors[0])
    sky.addColorStop(.30,colors[1])
    sky.addColorStop(.55,colors[2])
    sky.addColorStop(.76,colors[3])
    ctx.fillStyle=sky
    ctx.fillRect(0,0,1200,720)
    ctx.fillStyle='#fff9dc'
    ctx.beginPath()
    ctx.arc(850,205,64,0,Math.PI*2)
    ctx.fill()
    for (let i=0;i<3;i++) {
      ctx.fillStyle=colors[4+i]
      ctx.beginPath()
      for(let x=0;x<=1200;x+=5) ctx.lineTo(x,365+i*56+Math.sin(x*.006+i*4)*49+Math.sin(x*.014+i)*18)
      ctx.lineTo(1200,550)
      ctx.lineTo(0,550)
      ctx.fill()
    }
    for(let i=0;i<44;i++) {
      const x=(i*271)%1200
      const h=65+Math.cos(i*44)*29+Math.pow(Math.abs(x-600)/600,3)*320
      ctx.fillStyle=colors[i%3===0?7:8]
      if((season==='spring'||season==='autumn') && i%3!==0) {
        ctx.fillRect(x-5,730-h,10,h)
        const leaves=season==='spring'?['#ef96ac','#ffbed0','#ffe3e3']:['#c34b25','#f38a27','#ffca49']
        for(let k=0;k<5;k++) {
          ctx.fillStyle=leaves[(i+k)%3]
          ctx.beginPath()
          ctx.arc(x+Math.sin(k*2.4)*h*.19,715-h*(.7+k*.09),h*.24,0,2*Math.PI)
          ctx.fill()
        }
        continue
      }
      for(let j=0;j<4;j++) {
        const y=735-h+j*h*.18
        const w=h*(.12+j*.026)
        ctx.beginPath()
        ctx.moveTo(x,y)
        ctx.lineTo(x-w,y+h*.5)
        ctx.lineTo(x+w,y+h*.5)
        ctx.fill()
        if(season==='winter') {
          ctx.save()
          ctx.clip()
          ctx.fillStyle='#f6fbff'
          ctx.fillRect(x-w,y,2*w,h*.33)
          ctx.restore()
        }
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
  const rays=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({
    map:windowLight(),transparent:true,depthWrite:false,
  }))
  rays.rotation.x=-Math.PI/2
  rays.position.y=.002
  root.add(rays)
  for(const sign of [-1,1]) {

    block(root,trim,.15,.1,d,sign*3.575,.04,0)
  }
  block(west,plaster,.15,h,d+.3,-3.575,h/2,0)
  block(east,plaster,.15,h,d+.3,3.575,h/2,0)
  block(north,plaster,2.4,h,.15,-2.3,h/2,-2.575)
  block(north,plaster,.6,h,.15,3.2,h/2,-2.575)
  block(north,plaster,4,.27,.15,.9,h-.135,-2.575)
  // A glazed loggia beyond the sliding doors. Keep its deck visible in cutaway views.
  block(root,trim,2.55,.1,.15,-2.375,.04,-2.575)
  block(root,trim,.75,.1,.15,3.275,.04,-2.575)
  block(root,'#bf9166',4.24,.26,1.34,.9,-.19,-3.33,.04)
  block(root,'#967456',4.24,.08,1.34,.9,-.06,-3.33)
  for(let i=0;i<9;i++) {
    block(root,i%2?'#ce9f70':'#dab081',4.13,.05,.139,.9,-.012,-2.73-i*.146,.005)
  }
  block(root,wood,4.14,.035,.23,.9,.012,-2.54)
  for(const z of [-2.49,-2.57]) block(root,'#967857',4,.012,.014,.9,.035,z)
  const outlook=new T.Group()
  outlook.position.z=-1.33
  north.add(outlook)
  const metal='#486062'
  for(const x of [-1.14,2.94]) {
    block(root,wood,.11,.08,1.35,x,.035,-3.31)
    block(root,metal,.046,.95,.046,x,.49,-2.72)
    block(root,metal,.046,.95,.046,x,.49,-3.9)
    block(root,metal,.05,.05,1.24,x,.97,-3.31)
    for(let i=1;i<6;i++) block(root,metal,.019,.88,.019,x,.52,-2.72-i*.196)
    block(north,trim,.105,.12,1.39,x,2.37,-3.23)
  }
  block(root,metal,4.14,.055,.055,.9,.97,-3.87)
  block(root,metal,4.14,.04,.04,.9,.14,-3.87)
  for(let i=1;i<20;i++) block(root,metal,.022,.82,.022,-1.14+i*.204,.55,-3.87)
  // Two panels stack at each side, leaving a clear centre opening.
  for(const x of [-1.08,-.14,1.94,2.88]) {
    block(north,trim,.064,2.32,.08,x,1.2,-2.52)
    if(x>-.5 && x<2) block(north,metal,.036,.33,.06,x,1.03,-2.456)
  }
  for(const x of [-.61,2.41]) block(north,trim,.98,.066,.08,x,.078,-2.52)
  block(outlook,trim,4.12,.1,.19,.9,2.37,-2.53)
  let season:ReturnType<typeof currentSeason>=currentSeason()
  const view=new T.Mesh(new T.PlaneGeometry(4,2.32),new T.MeshBasicMaterial({map:landscape(season)}))
  view.position.set(.9,1.22,-2.61)
  outlook.add(view)
  const mist=cloudLayer()
  const cloudHeight=2.32*300/720
  const sky=new T.Mesh(new T.PlaneGeometry(4,cloudHeight),new T.MeshBasicMaterial({
    map:mist,transparent:true,opacity:.94,depthWrite:false,
  }))
  sky.position.set(.9,2.38-cloudHeight/2,-2.605)
  outlook.add(sky)
  // Two repeating layers stay behind the window frame and share the ambient clock.
  const snow=[0,1].map(layer=>{
    const map=painted(600,360,ctx=>{
      ctx.fillStyle='white'
      for(let i=0;i<(layer?48:96);i++) {
        ctx.beginPath()
        ctx.arc(6+(i*137+layer*63)%588,6+(i*71+i*i*3)%348,1.8+layer*1.6+i%3*.55,0,2*Math.PI)
        ctx.fill()
      }
    })
    map.wrapS=map.wrapT=T.RepeatWrapping
    const sheet=new T.Mesh(view.geometry,new T.MeshBasicMaterial({
      map,transparent:true,opacity:layer ? .98 : .74,depthWrite:false,
    }))
    sheet.position.set(.9,1.22,-2.59+layer*.006)
    sheet.visible=season==='winter'
    outlook.add(sheet)
    return sheet
  })
  // Keep the reflection above the near tree line, in the open water.
  const glints=Array.from({length:2},(_,phase)=>{
    const map=painted(720,72,ctx=>{
      ctx.fillStyle='#fffbea'
      for(let i=0;i<24;i++) {
        ctx.fillRect((i*137+phase*53)%660,(i*31+phase*17)%68,12+i*7%46,2+i%3)
      }
    })
    const water=new T.Mesh(new T.PlaneGeometry(2.4,.232),
      new T.MeshBasicMaterial({map,transparent:true,opacity:.32,depthWrite:false}))
    water.position.set(.9,2.38-2.32*590/720,-2.605)
    outlook.add(water)
    return water
  })
  function daylight(seconds:number) {
    const next=currentSeason()
    if(next!==season) {
      season=next
      view.material.map?.dispose()
      view.material.map=landscape(season)
      snow.forEach(sheet=>sheet.visible=season==='winter')
    }
    if(season==='winter') snow.forEach(({material},i)=>{
      material.map!.offset.set(-seconds*.022+.024*Math.sin(seconds*1.3+i),seconds*(.15+i*.10))
    })
    // The lower cloud crosses the sun at (850,205) in the landscape texture.
    const drift=(seconds*24)%1200
    mist.offset.x=-drift/1200
    const distance=Math.abs(clouds[1][0]+drift-850)
    const clear=T.MathUtils.smoothstep(distance,35,220)
    rays.material.opacity=.2+.8*clear
    rays.material.map!.offset.x=.025*Math.sin(seconds*.28)
    glints.forEach((water,i)=>{
      const phase=seconds*1.35+i*Math.PI
      water.position.x=.9+.052*Math.sin(phase)
      water.material.opacity=(.28+.21*Math.cos(phase))*(.55+.45*clear)
    })
    return 1.15+.85*clear
  }
  for(let i=0;i<=4;i++) block(outlook,trim,.065,2.32,.135,-1.1+i,1.21,-2.52)
  block(outlook,trim,4,.055,.12,.9,1.94,-2.52)
  block(north,'#b28a5c',4.55,.038,.045,.9,2.46,-2.33)
  for(const side of [-1,1]) {
    for(let fold=0;fold<7;fold++) {
      const curtain=block(north,fold%2?'#e7d4b8':'#f7e8ce',.094,2.36,.1,.9+side*(1.79+.065*fold),1.25,-2.31+.035*(fold%2),.045)
      curtain.rotation.z=side*(fold-3)*.008
    }
  }
  // Offset entry with a side-facing front door and a flush tiled threshold.
  block(south,plaster,.76,h,.15,-3.12,h/2,2.575)
  block(south,plaster,4.82,h,.15,1.09,h/2,2.575)
  block(root,trim,.91,.1,.15,-3.195,.04,2.575)
  block(root,trim,4.97,.1,.15,1.165,.04,2.575)
  block(root,wood,1.72,.26,1.34,-2.03,-.19,3.33,.04)
  block(root,'#b3a99b',1.72,.065,1.5,-2.03,-.031,3.25)
  for(let i=0;i<3;i++) for(let j=0;j<3;j++)
    block(root,(i+j)%2?'#e1d9cb':'#ede5d7',.47,.024,.443,-2.51+i*.48,.006,2.729+j*.453,.004)
  block(south,plaster,1.72,h,.14,-2.03,h/2,3.93)
  block(east,plaster,.14,h,1.21,-1.25,h/2,3.255)
  block(root,trim,1.72,.1,.14,-2.03,.04,3.93)
  block(root,trim,.14,.1,1.21,-1.25,.04,3.255)
  block(west,plaster,.14,h,1.21,-2.81,h/2,3.255)
  block(west,'#75523c',.09,2.22,1.09,-2.71,1.11,3.25)
  block(west,'#a96f46',.06,2.14,.96,-2.65,1.07,3.25)
  for(let i=0;i<6;i++) block(west,i%2?'#c58a59':'#cb9060',.024,2.08,.149,-2.61,1.07,2.86+i*.156)
  block(west,metal,.035,.27,.078,-2.578,1,3.57)
  block(west,'#e1b572',.07,.04,.18,-2.54,1.04,3.51)
  block(west,metal,.036,.046,.046,-2.575,1.54,3.25)
  block(south,trim,4.82,.13,.05,1.09,.065,2.475)
  block(east,trim,.05,.13,d,3.475,.065,0)
  block(north,trim,2.4,.13,.05,-2.3,.065,-2.475)
  const shadow=new T.Mesh(new T.PlaneGeometry(10,10),new T.MeshBasicMaterial({
    transparent:true, depthWrite:false, map:painted(600,480,ctx=>{
      ctx.filter='blur(23px)'
      ctx.fillStyle='#68462965'
      ctx.fillRect(76,112,440,256)
      ctx.fillRect(222,50,264,75)
      ctx.fillRect(122,353,112,77)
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
  return {root,face,daylight}
}
