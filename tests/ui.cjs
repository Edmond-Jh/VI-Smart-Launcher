const { chromium } = require('playwright')
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict')
const temp = fs.mkdtempSync(path.resolve('dist/ui-'))
const exe = cp.spawn(path.resolve('dist/VI-Smart-Launcher.exe'), ['--test-server', temp], {
  windowsHide: true,
})
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function test() {
  const urlfile = path.join(temp, 'endpoint.txt')
  for (let i = 0; i < 80 && !fs.existsSync(urlfile); i++) await sleep(100)
  const url = fs.readFileSync(urlfile, 'utf8').trim()
  const browser = await chromium.launch({
    channel: process.env.VI_BROWSER || 'chrome',
    headless: true,
    timeout: 14000,
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 860 } })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('requestfailed', (r) => {
      if (r.url().startsWith(url)) errors.push(r.failure()?.errorText || 'Local asset error')
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    const snap = (name) =>
      page.screenshot({ path: 'dist/' + name + '.png', fullPage: true, animations: 'disabled' })
    const btn = (name) => page.getByRole('button', { name, exact: true })
    let mode = 'dns',
      hits = 0,
      releases = 0
    const base = require('../app/snapshot.json')
    const stamp = new Date(Math.max(Date.now() - 10000, Date.parse(base.updated) + 1000)).toISOString()
    const rows = base.rows.filter((r) => r.status !== 'nominated')
    const reports = Object.fromEntries(
      rows.map((r) => [
        r.id,
        {
          name: r.name,
          rt: r.rt,
          status: r.status,
          reports: r.reports,
          memoryAtLeast: { ram: !!r.minRam, vram: !!r.minVram },
          byVendor: Object.fromEntries(r.vendor.split(', ').map((v) => [v, { reports: r.reports }])),
          gta: { fps: r.id === 'vodka' ? 30 : r.fps, ramGb: r.ram, vramGb: r.vram },
          crashesPerHour: r.crash,
        },
      ]),
    )
    const catalog = base.rows.map((r) => ({
      name: r.name,
      id: r.id,
      repo: r.id === 'vodka' ? r.repo : undefined,
      status: r.id === 'cnf' ? 'retired' : r.status,
    }))
    catalog.push({ id: 'fixture-new', name: 'Sample build', status: 'nominated' })
    const ok = (value) => ({ ok: true, value: JSON.stringify(value) })
    await page.route(url + 'feed', (route) => {
      hits++
      const data = {
        updated: mode === 'old' ? base.updated : stamp,
        builds: mode === 'short' ? { vodka: reports.vodka } : reports,
      }
      return route.fulfill({ json: mode === 'dns' ? { ok: false, error: 'dns' } : ok(data) })
    })
    await page.route(url + 'catalog', (route) =>
      route.fulfill({
        json:
          mode === 'dns' || mode === 'partial' ? { ok: false, error: 'dns' } : ok({ builds: catalog }),
      }),
    )
    await page.route(url + 'release', (route) => {
      releases++
      assert.equal(route.request().postData(), 'skuza-oss/vodka')
      return route.fulfill({
        json: ok({ draft: false, prerelease: false, tag_name: 'v0.7.7-test', published_at: stamp }),
      })
    })
    let updateChecks = 0, installs = 0
    const upgrade = {tag: 'v0.10.0', hash: 'a'.repeat(64), size: 1048576}
    await page.route(url + 'check-update', route => {
      updateChecks++
      return route.fulfill({ json: { ok: true, value: updateChecks === 1 ? null : upgrade } })
    })
    await page.route(url + 'install-update', route => {
      installs++
      assert.equal(route.request().postData(), upgrade.tag + '|' + upgrade.hash)
      return route.fulfill({ json: installs === 1 ? {ok:false, error:'update-invalid'} : {ok:true,value:true} })
    })
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 12000 })
    const credit = 'Designed and created by Edmond'
    const verifyCredit = async (label, close, lang) => {
      await page.locator('footer').getByText(credit, { exact: true }).waitFor()
      assert.equal(await page.locator('html').getAttribute('lang'), lang)
      assert.equal(await page.locator('html').getAttribute('dir'), lang === 'fa' ? 'rtl' : 'ltr')
      await btn(label).click()
      const about = page.getByRole('dialog', { name: label })
      await about.getByText(credit, { exact: true }).waitFor()
      await about.getByText('VI Smart Launcher · v' + require('../package.json').version).waitFor()
      await snap('info-' + lang)
      await btn(close).click()
    }
    await btn('English').waitFor()
    await page.locator('.coast').waitFor()
    await page.waitForLoadState('load')
    await snap('home-fa')
    await verifyCredit('اطلاعات برنامه و منابع', 'بستن', 'fa')
    await btn('English').click()
    await btn('Browse projects').waitFor()
    await verifyCredit('Info & sources', 'Close', 'en')
    await btn('Settings').click()
    await page.getByText('No newer stable release is available.').waitFor()
    assert.equal(updateChecks, 1)
    await page.getByLabel('Check GitHub for launcher updates at startup').uncheck()
    await btn('Check for updates').click()
    await page.getByText('Release notes v0.10.0', {exact:false}).waitFor()
    assert.equal(installs, 0)
    await page.getByRole('button', {name:/Download and open Setup/}).click()
    await page.getByText(/Update verification failed/).waitFor()
    assert.equal(installs, 1)
    const languages = page.getByRole('group', { name: 'Language' })
    assert.equal(
      await languages.getByRole('button', { name: 'English' }).getAttribute('aria-pressed'),
      'true',
    )
    await languages.getByRole('button', { name: 'فارسی' }).click()
    const persisted = page.waitForResponse(
      (r) => r.url() === url + 'prefs' && JSON.parse(r.request().postData()).fa === false,
    )
    await page
      .getByRole('group', { name: 'زبان برنامه' })
      .getByRole('button', { name: 'English' })
      .click()
    await persisted
    await btn('Close').click()
    await page.reload()
    await btn('Browse projects').waitFor()
    await snap('home-en')
    assert.ok(await page.locator('.pick').count() <= 3)
    assert.equal(await btn('Install').count(),1)
    await page.route(url+'install-project', async route=>{
      assert.equal(route.request().postData(),'vodka')
      const state=await (await page.request.post(url+'state',{headers:{'X-VI':'1',Origin:new URL(url).origin},data:''})).json()
      return route.fulfill({json:{ok:true,value:[{name:'VODKA',id:'test',hash:state.value.project.hash,path:'sample.exe',pid:0,elapsed:0}]}})
    })
    await btn('Install').click()
    await btn('Open VODKA').waitFor()
    await page.unroute(url+'install-project')
    await page.reload()
    await btn('Add local build').waitFor()
    assert.equal(updateChecks, 2)
    await btn('Browse projects').click()
    await page.locator('.syncWarning').filter({ hasText: 'DNS' }).waitFor()
    assert.equal(await page.locator('tbody tr').count(), 108)
    await btn('Retired 44').click()
    assert.equal(await page.locator('tbody tr').count(), 44)
    await btn('All 108').click()
    await page.locator('summary').click()
    assert.equal(await page.locator('.delta').count(), 12)
    await page.locator('.history').getByText('25.2 → 25.1', { exact: true }).waitFor()
    await page.locator('summary').click()
    await page.screenshot({ path: 'dist/tracker.png' })
    const fps = page.getByLabel('Minimum FPS')
    await fps.selectOption('0')
    assert.equal(await page.locator('tbody tr').count(), 12)
    await fps.selectOption('25')
    await page.getByLabel('Minimum reports').selectOption('100')
    assert.equal(await page.locator('tbody tr').count(), 3)
    await page.getByText('3 of 108 projects', { exact: true }).waitFor()
    await btn('Clear filters').click()
    assert.equal(await page.locator('tbody tr').count(), 108)
    await fps.selectOption('30')
    assert.equal(await page.locator('tbody tr').count(), 0)
    await btn('Clear filters').click()
    assert.equal(await fps.inputValue(), '-1')
    await page.getByPlaceholder('Search projects…').fill('cnf')
    assert.equal(await page.locator('tbody tr').count(), 1)
    await btn('Star LarpCity').click()
    await btn('Compare').click()
    await page.locator('dialog[open]').waitFor()
    await snap('compare')
    await btn('Close').click()
    await btn('My system').click()
    await btn('Rescan').click()
    await page.locator('.toast').filter({ hasText: 'Hardware scan complete.' }).waitFor()
    await btn('File check').click()
    assert.equal(await btn('Run scan').isDisabled(), true)
    await btn('Overview').click()
    await btn('Add local build').click()
    await btn('Choose EXE').waitFor()
    const viPath='D:\\Games\\GTA VI\\GTA6.exe'
    let savedPath=''
    await page.route(url+'detect-vi',route=>route.fulfill({json:{ok:true,value:[viPath]}}))
    await page.route(url+'save-vi',route=>{
      savedPath=route.request().postData()
      return route.fulfill({json:{ok:true,value:[]}})
    })
    await page.locator('dialog').getByText('Rescan folders').click()
    await page.getByText(viPath,{exact:true}).waitFor()
    assert.equal(savedPath,'')
    await btn('Save path').click()
    await btn('Choose EXE').waitFor({state:'hidden'})
    assert.equal(savedPath,viPath)
    await page.unroute(url+'detect-vi')
    await btn('Add local build').click()
    await btn('Rescan folders').click()
    await btn('Save path').waitFor({state:'hidden'})
    await btn('Close').click()
    let shelf = []
    for (const key of ['library','add','profile','favorite','remove','launch']) {
      await page.route(url + key, route => {
        const id = route.request().postData()
        if (key === 'add') {
          const name = shelf.length ? 'GTA VI • Backup' : 'GTA VI • Main'
          shelf.push({id:name,name,path:'C:\\Games\\'+(shelf.length?'Archive':'Current')+'\\Game.exe',favorite:false,confirmLaunch:false,
            notes:'',hash:'a'.repeat(64),pid:0,elapsed:0,last:0})
        }
        if (key === 'profile') {
          const data = JSON.parse(id)
          Object.assign(shelf.find(g=>g.id===data.id),data)
        }
        if (key === 'favorite') shelf.find(g=>g.id===id).favorite=true
        if (key === 'remove') shelf=shelf.filter(g=>g.id!==id)
        return route.fulfill({json:{ok:true,value:shelf}})
      })
    }
    await btn('Builds').click()
    await page.getByText('Add your first build').waitFor()
    await btn('Add build').click()
    await btn('Profile GTA VI • Main').waitFor()
    await btn('Add build').click()
    await btn('Profile GTA VI • Backup').waitFor()
    const searchBuild = page.getByPlaceholder('Search by build name or path')
    await searchBuild.fill('archive')
    assert.equal(await page.locator('.gameCard').count(),1)
    await searchBuild.fill('')
    await btn('Favorite GTA VI • Main').click()
    await btn('Favorites').click()
    await btn('Profile GTA VI • Backup').waitFor({state:'hidden'})
    await btn('Favorites').click()
    await page.locator('.toast').waitFor({state:'hidden',timeout:8000})
    await snap('library-en')
    await btn('Profile GTA VI • Main').click()
    await page.getByLabel('Build name').fill('GTA VI • Test')
    await page.getByLabel('Ask before launching this build').check()
    await btn('Save profile').click()
    await btn('Profile GTA VI • Test').waitFor()
    assert.equal(shelf[0].confirmLaunch,true)
    await btn('فارسی').click()
    await page.setViewportSize({width:390,height:780})
    await btn('پروفایل GTA VI • Test').waitFor()
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    await snap('library-fa')
    await page.setViewportSize({width:1280,height:860})
    await btn('English').click()
    await btn('Profile GTA VI • Test').click()
    await btn('Remove profile').click()
    await btn('Confirm removal').click()
    await btn('Profile GTA VI • Backup').waitFor()
    assert.equal(shelf.length,1)
    await page.unroute(url+'library')
    console.log('Build profiles UI PASS: add, favorite, profile, Persian mobile layout, unlink')
    await page.reload()
    await btn('Projects').click()
    await page.getByLabel('Filter', { exact: true }).selectOption('star')
    assert.equal(await page.locator('tbody tr').count(), 1)
    await page.locator('.source').click()
    await page.locator('input[type=file]').setInputFiles({
      name: 'community.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({
          updated: '2026-12-11T00:00:00Z',
          builds: {
            t: {
              name: 'Fixture',
              reports: 40,
              byVendor: { NVIDIA: { reports: 40 } },
              gta: { fps: 25, vramGb: 6, ramGb: 12 },
              crashesPerHour: 0.1,
            },
          },
        }),
      ),
    })
    await page.getByText('Report loaded', { exact: false }).first().waitFor()
    await btn('Close').click()
    await page.locator('tbody').getByText('Fixture').waitFor()
    await page.locator('.source').click()
    await btn('Restore snapshot').click()
    await btn('Close').click()
    await page.locator('tbody').getByText('LarpCity · CNF').waitFor()
    await page.locator('.source').click()
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
    await page.locator('dialog').getByText('This is not a valid PortWatch community file.').waitFor()
    await btn('Close').click()
    await page.locator('tbody').getByText('LarpCity · CNF').waitFor()
    await btn('فارسی').click()
    await page.locator('summary').click()
    await page.screenshot({ path: 'dist/tracker-fa.png' })
    await page.getByLabel('حداقل FPS').selectOption('0')
    await page.getByLabel('حداقل تعداد گزارش').selectOption('100')
    await btn('پاک کردن فیلترها').click()
    await page.locator('summary').click()
    await btn('English').click()
    mode = 'ok'
    await btn('Refresh data').click()
    await page.locator('summary').click()
    await page.locator('.history').getByText('Sample build', { exact: true }).waitFor()
    await page.locator('.history').getByText('Testing → Retired', { exact: true }).waitFor()
    await page.locator('.history').getByText('v0.7.6 → v0.7.7-test', { exact: true }).waitFor()
    await page.locator('.history').getByText('27.8 → 30', { exact: true }).waitFor()
    await btn('New 1').click()
    assert.equal(await page.locator('tbody tr').count(), 1)
    await btn('All 109').click()
    assert.equal(await page.locator('tbody tr').count(), 109)
    assert.equal(releases, 1)
    await page.screenshot({ path: 'dist/changes.png' })
    await btn('Refresh data').click()
    await btn('Refresh data').waitFor()
    assert.equal(releases, 1)
    mode = 'old'
    await btn('Refresh data').click()
    await page.getByText('Older report ignored.', { exact: false }).waitFor()
    mode = 'short'
    await btn('Refresh data').click()
    await page.getByText('Incomplete report ignored.', { exact: false }).waitFor()
    assert.equal(await page.locator('tbody tr').count(), 109)
    mode = 'partial'
    await btn('Refresh data').click()
    await page.getByText('Catalog incomplete.', { exact: false }).waitFor()
    assert.equal(await page.locator('tbody tr').count(), 109)
    mode = 'dns'
    await page.reload()
    await btn('Projects').click()
    await page.locator('.syncWarning').filter({ hasText: 'DNS' }).waitFor()
    assert.equal(await page.locator('tbody tr').count(), 109)
    await page.locator('tbody').getByText('v0.7.7-test', { exact: true }).waitFor()
    const checks = hits
    await page.locator('.tracker input').uncheck()
    await page.waitForTimeout(100)
    await page.reload()
    await btn('Projects').click()
    assert.equal(await page.locator('.tracker input').isChecked(), false)
    assert.equal(hits, checks)
    await page.clock.install()
    await page.locator('.tracker input').check()
    await page.locator('.syncWarning').filter({ hasText: 'DNS' }).waitFor()
    assert.equal(hits, checks + 1)
    await page.clock.fastForward(14 * 60000)
    assert.equal(hits, checks + 1)
    await page.clock.fastForward(60000 + 1000)
    await page.locator('.syncWarning').filter({ hasText: 'DNS' }).waitFor()
    assert.equal(hits, checks + 2)
    console.log(
      'Tracker PASS: start and interval, opt out, status filters, releases, metrics and cache recovery across failed syncs',
    )
    await btn('Overview').click()
    await page.setViewportSize({ width: 800, height: 720 })
    await snap('narrow')
    await verifyCredit('Info & sources', 'Close', 'en')
    await page.setViewportSize({ width: 390, height: 780 })
    await verifyCredit('Info & sources', 'Close', 'en')
    await btn('فارسی').click()
    await verifyCredit('اطلاعات برنامه و منابع', 'بستن', 'fa')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    await btn('پروژه‌ها').click()
    await page.screenshot({ path: 'dist/tracker-fa-narrow.png' })
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.deepEqual(errors, [])
    await btn('English').click()
    await btn('Settings').click()
    await page.getByLabel('Check GitHub for launcher updates at startup').check()
    await page.getByRole('button', {name:/Download and open Setup/}).waitFor()
    await btn('Close').click()
    await btn('Review update').click()
    await page.getByRole('button', {name:/Download and open Setup/}).click()
    await page.getByText(/Setup opened/).waitFor()
    assert.equal(installs, 2)
    assert.deepEqual(errors, [])
    console.log(
      'UI PASS: English and Persian, footer and Info creator credits, saved language, filters, pair, scan, file check, game picker entry, import, reset, 800px and 390px',
    )
  } finally {
    await browser.close()
  }
}
test()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => exe.kill())
