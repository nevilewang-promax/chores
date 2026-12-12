import assert from 'node:assert/strict'
import {webkit,devices} from 'playwright'

const browser = await webkit.launch()
try {
  const page = await browser.newPage({...devices['iPhone 13'],serviceWorkers:'block'})
  page.setDefaultTimeout(5000)
  const profile = {id:'sample',name:'测试',balance:0}
  const rooms = [{id:'k',name:'厨房'}]
  const templates = [{id:'1',roomId:'k',title:'洗碗',estimate:15}]
  const writes = []
  await page.route('**/auth/v1/**',r=>r.fulfill({json:{
    access_token:'sample',refresh_token:'sample',expires_in:3600,token_type:'bearer',user:profile,
  }}))
  await page.route('**/api/**',r=>{
    if (r.request().method()==='GET') return r.fulfill({json:{profile,household:{id:'home'},rooms,templates}})
    const body = r.request().postDataJSON()
    writes.push({path:new URL(r.request().url()).pathname,body})
    for (const item of body.templates ?? []) templates.push({...item,id:String(templates.length+1),roomId:body.roomId})
    return r.fulfill({json:{ok:true}})
  })
  await page.goto(process.env.CHORES_WEB_URL || 'http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'})
  await page.getByLabel('邮箱').fill('sample@example.test')
  await page.getByLabel('密码').fill('sample123')
  const click = name=>page.getByRole('button',{name}).click()
  await click(/^登录$/)
  await click('家务库')
  await click('新建模板')
  const presets = page.getByRole('region',{name:'常用家务'})
  assert.ok(await presets.getByRole('button',{name:/洗碗.*已添加/}).isDisabled())
  await click(/清洗水槽/)
  await presets.getByRole('button',{name:'通用'}).click()
  await click(/拖地/)
  assert.equal(writes.length,0)
  await click('添加 2 个模板')
  await page.getByRole('button',{name:'编辑模板 拖地'}).waitFor()
  assert.equal(writes.length,1)
  assert.ok(writes[0].path.endsWith('/api/templates/import'))
  assert.equal(writes[0].body.roomId,'k')
  assert.deepEqual(writes[0].body.templates.map(item=>item.title),['清洗水槽','拖地'])
  assert.ok(writes[0].body.templates.every(item=>!item.recurrence && item.estimate && item.icon && item.background))
  await click('新建模板')
  assert.ok(await presets.getByRole('button',{name:/清洗水槽.*已添加/}).isDisabled())
  await page.getByLabel('家务名称').fill('手写草稿')
  await click('每周一')
  await click(/清洁灶台/)
  await click('添加 1 个模板')
  await presets.getByRole('button',{name:/清洁灶台.*已添加/}).waitFor()
  assert.equal(await page.getByLabel('家务名称').inputValue(),'手写草稿')
  assert.ok(!writes[1].body.templates[0].recurrence)
  console.log('PASS mobile presets, cross-category selection, duplicates, draft and schedule isolation')
} finally {
  await browser.close()
}
