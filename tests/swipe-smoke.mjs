import assert from 'node:assert/strict'
import {webkit, devices} from 'playwright'

const browser = await webkit.launch()
try {
  const page = await browser.newPage({...devices['iPhone 13'], serviceWorkers:'block'})
  const colors = ['default', 'mint', 'sky', 'lavender', 'peach', 'sand']
  const tasks = colors.map((background, index) => ({
    id: String(index), title: background, background, icon:'dish', status:'open', estimate:10,
  }))
  const profile = {id:'sample', name:'测试', balance:0}
  let claims = 0
  await page.route('**/auth/v1/token**', route => route.fulfill({json:{
    access_token:'sample', refresh_token:'sample', expires_in:3600, token_type:'bearer', user:profile,
  }}))
  await page.route('**/api/state', route => route.fulfill({json:{profile, household:{id:'home'}, tasks}}))
  await page.route('**/api/tasks/*/claim', route => {
    claims++
    return route.fulfill({status:409, json:{error:'认领冲突'}})
  })
  await page.goto('http://127.0.0.1:4173/', {waitUntil:'domcontentloaded'})
  await page.getByLabel('邮箱').fill('sample@example.test')
  await page.getByLabel('密码').fill('sample123')
  await page.getByRole('button', {name:'登录', exact:true}).click()
  await page.getByRole('button', {name:'任务',exact:true}).click()
  const card = page.locator('.swipe-card')
  async function drag(distance) {
    const box = await card.boundingBox()
    const x = box.x + (distance > 0 ? 20 : box.width - 20)
    const y = box.y + box.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + distance, y, {steps: 8})
    await page.waitForFunction(dx => {
      const element = document.querySelector('.swipe-card')
      return Math.abs(new DOMMatrix(getComputedStyle(element).transform).m41 - dx) < 1
    }, distance, {timeout:3000})
    await page.mouse.up()
  }
  async function centered() {
    await page.waitForFunction(() => {
      const card = document.querySelector('.swipe-card')
      return card && Math.abs(new DOMMatrix(getComputedStyle(card).transform).m41) < 1
    }, undefined, {timeout:3000})
  }
  await drag(32)
  await centered()
  assert.equal(claims, 0)
  await drag(260)
  await page.getByText('认领冲突').waitFor()
  await centered()
  assert.equal(claims, 1)
  for (const color of colors) {
    await card.getByText(color, {exact:true}).waitFor()
    const [surface, icon] = await card.evaluate(element => [
      getComputedStyle(element).backgroundColor,
      getComputedStyle(element.querySelector('.room-task-icon')).backgroundColor,
    ])
    assert.equal(surface, icon, color)
    await drag(-260)
  }
  await page.getByRole('button', {name:'重新查看'}).click()
  await card.press('ArrowLeft')
  await card.getByText('mint').waitFor()
  assert.equal(claims, 1)
  console.log('PASS short swipe, full travel, failed claim recovery, six card colors and keyboard skip')
} finally {
  await browser.close()
}
