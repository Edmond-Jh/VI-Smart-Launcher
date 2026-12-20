// Render documentation with fixed demo hardware in a disposable profile.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')
const assert = require('node:assert/strict')
const temp = fs.mkdtempSync(path.resolve('dist/docs-'))
const dir = path.resolve('docs/images')
const machine = {
  cpu: 'AMD Ryzen 7 7700X', threads: 16, ram: 32, os: 'Windows 11',
  gpus: [{ name: 'NVIDIA GeForce RTX 4070 Ti SUPER', vram: 16, driver: 'Demo' }],
  disks: [{ id: 'C:', total: 1024, free: 640 }]
}
async function capture() {
  fs.mkdirSync(dir, {recursive:true})
  const host = spawn(path.resolve('dist/VI-Smart-Launcher.exe'), ['--test-server', temp], {windowsHide:true})
  let browser
  try {
    const file = path.join(temp,'endpoint.txt')
    for(let i=0;i<100&&!fs.existsSync(file);i++) await new Promise(resolve=>setTimeout(resolve,80))
    const url = fs.readFileSync(file, 'utf8').trim()
    browser = await chromium.launch({channel:process.env.VI_BROWSER||'chrome',headless:true})
    const page = await browser.newPage({viewport:{width:1360,height:925},timezoneId:'UTC',locale:'en-US',reducedMotion:'reduce'})
    await page.route(url+'state',route=>route.fulfill({json:{ok:true,value:{
      prefs:JSON.stringify({fa:false,auto:false}),cache:'',games:[],machine,
      project:{id:'vodka',label:'VODKA v0.8.1',hash:'a'.repeat(64)}
    }}}))
    // The report date and preview clock refer to the same snapshot.
    await page.clock.setFixedTime(new Date(require('../app/snapshot.json').updated))
    const btn = name=>page.getByRole('button',{name,exact:true})
    const save = async(name,fullPage=false)=>{
      assert.equal(await page.locator('html').getAttribute('lang'),name==='persian'?'fa':'en')
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => document.fonts.ready.then(() => true))
      await page.screenshot({path:path.join(dir,name+'.png'),fullPage,animations:'disabled'})
    }
    await page.goto(url,{waitUntil:'load'})
    await btn('Browse projects').waitFor()
    await page.locator('.coast').waitFor()
    await page.getByText('Ryzen 7 7700X',{exact:true}).waitFor()
    assert.equal(await page.locator('.pickRank').count(),3)
    assert.equal(await page.locator('.pick a.sourceJump').count(),3)
    assert.equal(await btn('Install').count(),1)
    await save('overview',true)
    await btn('Browse projects').click()
    await page.locator('summary').click()
    await page.locator('.delta').first().waitFor()
    await save('tracker')
    await btn('فارسی').click()
    await btn('خانه').click()
    await btn('English').waitFor()
    await save('persian',true)
    console.log('Rendered English, Persian and tracker previews')
  } finally {
    host.kill()
    if(browser) await browser.close()
  }
}
capture().catch(err=>{console.error(err);process.exitCode=1})
