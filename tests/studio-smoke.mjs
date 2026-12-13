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
    if(r.request().method()==='GET') return r.fulfill({json:{profile,members:[profile],household:{id:'home'},items,inventory,furniture}})
    const body=r.request().postDataJSON()
    writes.push(body)
    furniture.push(body)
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
  await tap(/^仓库$/)
  await tap(/^摆放$/)
  // Touch the centre of the room and drag onto the visible hob in the default view.
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y}]:[]})
  await touch('touchStart',195,416)
  await touch('touchMove',66,368)
  await touch('touchEnd')
  await page.getByText('灶台 · 切换台面').waitFor()
  await page.keyboard.press('Escape')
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
  assert.deepEqual(errors,[])
  console.log('studio smoke passed')
} finally { await browser.close() }
