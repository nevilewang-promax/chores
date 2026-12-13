import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:2,isMobile:true,serviceWorkers:'block'})
  page.setDefaultTimeout(10000)
  const url=process.env.CHORES_WEB_URL || 'http://127.0.0.1:4173/'
  if(process.env.STUDIO_DIST) await page.route(new URL(url).origin+'/**',r=>{
    const path=new URL(r.request().url()).pathname
    return r.fulfill({path:process.env.STUDIO_DIST+(path==='/'?'/index.html':path)})
  })
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  const profile={id:'sample',name:'测试',balance:300}
  const targets=[
    ['厨房',68,367],['卫生间',205,297],['玄关',43,401],['阳台',306,372],
    ['餐厅',221,413],['客厅',169,440],['就寝区',213,473],
  ]
  const rooms=[...targets.map(([zone])=>zone==='就寝区'?'卧室':zone),'厨房'].map((category,i)=>({
    id:String(i),name:'房间'+i,categories:[category],
  }))
  const tasks=rooms.map(({id},i)=>({
    id,roomId:id,title:'待办项目'+i,estimate:10,icon:'dish',status:'open',assigneeId:null,
    publishedAt:new Date(Date.now()-(i%3)*36*3600000).toISOString(),
  }))
  tasks[7]={...tasks[7],status:'claimed',assigneeId:profile.id}
  tasks.push({...tasks[0],id:'done',title:'已完成项目',status:'completed'})
  const items=[
    ['books','书本',.32,.24],['dining-table','餐桌',1.35,.8],['cabinet','矮柜',1.2,.42]
  ].map(([id,title,width,depth])=>({id,title,width,depth,slot:id,owned:true}))
  const inventory=items.map(({id})=>({itemId:id,ownerId:profile.id}))
  const furniture=[{...inventory[1],x:1,z:0,rotation:90},{...inventory[2],x:1,z:-2,rotation:0}]
  const writes=[]
  await page.route('**/auth/v1/**',r=>r.fulfill({json:{
    access_token:'sample',refresh_token:'sample',expires_in:3600,token_type:'bearer',user:profile,
  }}))
  await page.route('**/api/**',r=>{
    if(r.request().method()==='GET') return r.fulfill({json:{profile,members:[profile],household:{id:'home'},items,inventory,furniture,rooms,tasks}})
    const body=r.request().postDataJSON()
    writes.push(body)
    const action=new URL(r.request().url()).pathname.match(/tasks\/(\d+)\/(claim|complete)$/)
    if(action) {
      const t=tasks.find(t=>t.id===action[1])
      t.status=action[2]==='claim'?'claimed':'completed'
      t.assigneeId=profile.id
    } else furniture.push(body)
    return r.fulfill({json:{ok:true}})
  })
  await page.goto(url)
  await page.getByLabel('邮箱').fill('sample@example.test')
  await page.getByLabel('密码').fill('sample123')
  const tap=name=>page.getByRole('button',{name}).tap()
  await tap(/^登录$/)
  await page.locator('.studio canvas').waitFor()
  const capture=async name=>{
    if(process.env.STUDIO_SHOTS) {
      await page.waitForTimeout(300)
      await page.screenshot({path:process.env.STUDIO_SHOTS+'/'+name+'.png'})
    }
  }
  await page.waitForTimeout(500)
  await capture('home')
  if(process.env.STUDIO_SHOTS) {
    await page.waitForTimeout(9000)
    await capture('home-shade')
  }
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]})
  const dialog=page.getByRole('dialog')
  for(const [i,[zone,x,y]] of targets.entries()) {
    await page.touchscreen.tap(x,y)
    await dialog.waitFor()
    assert.equal(await dialog.getAttribute('aria-label'),zone+'任务')
    const text=await dialog.innerText()
    for(const task of tasks) {
      const expected=task.status!=='completed' && (task.roomId===String(i) || (i===0 && task.roomId==='7'))
      assert.equal(text.includes(task.title),expected,zone+' / '+task.title)
    }
    await tap(/^关闭$/)
    await dialog.waitFor({state:'hidden'})
  }
  await touch('touchStart',68,367)
  await touch('touchCancel')
  await touch('touchStart',68,367)
  await touch('touchMove',114,381)
  await touch('touchMove',68,367)
  await touch('touchEnd')
  assert.equal(await dialog.count(),0)
  await tap(/^恢复默认视角$/)
  await touch('touchStart',221,413)
  await page.getByRole('button',{name:'收回'}).waitFor()
  await touch('touchEnd')
  await page.keyboard.press('Escape')
  assert.equal(await dialog.count(),0)
  await page.getByRole('button',{name:'区域任务'}).press('Enter')
  await dialog.waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({state:'hidden'})
  assert.equal(writes.length,0)
  await tap(/^仓库$/)
  await tap(/^摆放$/)
  // Touch the centre of the room and drag onto the visible hob in the default view.
  await touch('touchStart',195,416)
  await touch('touchMove',66,368)
  await touch('touchEnd')
  await page.getByText('灶台 · 切换台面').waitFor()
  await page.keyboard.press('Escape')
  assert.equal(await dialog.count(),0)
  await tap(/^仓库$/)
  await tap(/^摆放$/)
  for(const name of ['地面','冰箱顶','料理台','灶台','餐桌','矮柜']) {
    await tap(new RegExp(name+' · 切换台面'))
  }
  await page.keyboard.press('Escape')
  assert.equal(writes.length,0)
  await tap(/^仓库$/)
  await tap(/^摆放$/)
  await tap(/切换台面/)
  await tap(/^旋转$/)
  await page.keyboard.press('ArrowDown')
  await capture('fridge')
  await tap(/^放好$/)
  await page.getByRole('button',{name:'仓库',exact:true}).waitFor()
  assert.equal(writes.length,1)
  assert.equal(writes[0].rotation,90)
  assert.ok(writes[0].x<-2.9 && writes[0].z>0 && writes[0].z<.26)
  await tap(/^仓库$/)
  await page.getByRole('listitem').filter({hasText:'书本'}).getByRole('button').tap()
  await tap(/冰箱顶 · 切换台面/)
  await tap(/料理台 · 切换台面/)
  await capture('hob')
  await tap(/^取消$/)
  assert.equal(writes.length,1)
  await page.touchscreen.tap(68,367)
  await dialog.getByText(/严重脏污/).waitFor()
  await tap(/^完成$/)
  await tap(/^记录完成$/)
  await dialog.waitFor({state:'hidden'})
  await page.touchscreen.tap(68,367)
  await dialog.getByText(/轻微脏污/).waitFor()
  await tap(/^认领$/)
  await tap(/^完成$/)
  await tap(/^记录完成$/)
  await dialog.waitFor({state:'hidden'})
  await page.touchscreen.tap(68,367)
  await dialog.getByText(/这里很干净/).waitFor()
  assert.deepEqual(writes.slice(1),[{minutes:10},{},{minutes:10}])
  assert.deepEqual(errors,[])
  console.log('studio smoke passed')
} finally { await browser.close() }
