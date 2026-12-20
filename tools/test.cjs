const assert = require('node:assert/strict'),
  fs = require('fs'),
  p = require('path'),
  cp = require('child_process'),
  esbuild = require('esbuild')
const {tag,checkTag}=require('./version.cjs')
assert.doesNotThrow(()=>checkTag(tag))
assert.throws(()=>checkTag('v0.0.0-invalid'),/Expected/)
const root = fs.mkdtempSync(p.resolve('dist/check-')),
  exe = p.resolve('dist/VI-Smart-Launcher.exe')
const csc = p.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
function run(bin, ...args) {
  cp.execFileSync(bin, args, { stdio: 'inherit', windowsHide: true, timeout: 30000 })
}
const model = p.join(root, 'model.cjs')
esbuild.buildSync({ entryPoints: ['app/model.ts'], platform: 'node', bundle: true, outfile: model })
const {
  parseFeed,
  parseCatalog,
  combine,
  differences,
  restoreFeed,
  releaseMeta,
  rank,
  initial,
  initialPrevious,
  assess,
  candidate,
  shortlist,
  checksumResult,
} = require(model)
assert.equal(initial.rows.length, 108)
const observed = differences(initialPrevious, initial)
assert.equal(observed.length, 12)
assert.ok(observed.every((d) => d.kind === 'metrics'))
assert.ok(observed.find((d) => d.id === 'victoryx').after.startsWith('25.1 / 10.9'))
assert.equal(initial.rows.filter((x) => x.status === 'testing').length, 52)
assert.equal(initial.rows.filter((x) => x.status === 'retired').length, 44)
assert.equal(initial.rows.filter((x) => x.fps != null).length, 12)
assert.equal(initial.rows.find((x) => x.id === 'vodka').version, 'v0.7.6')
assert.equal(restoreFeed(initial).rows.length, 108)
assert.equal(
  releaseMeta({ tag_name: 'v99', published_at: initial.updated, prerelease: true, draft: false }),
  undefined,
)
assert.throws(() => combine({ ...initial, updated: '2026-12-17T00:51:50Z' }, null, initial), /stale/)
const withoutLab = combine(
  { ...initial, rows: [{ ...initial.rows[0], status: 'unknown' }] },
  null,
  initial,
)
assert.equal(withoutLab.rows[0].status, 'retired')
assert.equal(differences(initial, withoutLab).length, 0)
assert.equal(withoutLab.rows.filter((x) => x.carried).length, 107)
assert.throws(() => parseCatalog({ builds: [null] }))
const catalog = parseCatalog({
  builds: [{ id: 'sample', name: 'Example', status: 'held', repo: 'not a repo' }],
})
assert.equal(catalog.get('sample').repo, undefined)
const update = combine({ ...initial, rows: initial.rows.slice(1) }, catalog, initial)
assert.deepEqual(
  differences(initial, update).map((x) => x.kind),
  ['new', 'unlisted'],
)
const gpu = { name: 'NVIDIA GeForce RTX 2070', vram: 8, driver: '' }
assert.equal(candidate(initial.rows, gpu, 32), undefined)
const best = rank(initial.rows, gpu, 32)[0]
assert.equal(best.status, 'testing')
assert.equal(best.vram, 10.9)
assert.equal(initial.rows.find((x) => x.id === 'cnf').name, 'LarpCity')
assert.equal(assess(best, gpu, 32), 'vram')
assert.equal(assess({ ...best, vendor: 'AMD' }, gpu, 32), 'vendor')
const report = {
  updated: '2026-12-11T00:00:00Z',
  builds: {
    test: {
      name: 'Example',
      status: 'active',
      reports: 93,
      byVendor: { NVIDIA: { reports: 80 } },
      gta: { fps: 90 },
      modes: { off: { reports: 40, crashesPerHour: 0.3, gta: { vramGb: 7, ramGb: 21, fps: 28 } } },
    },
  },
}
const item = parseFeed(report).rows[0]
assert.equal(item.fps, 28)
assert.equal(item.vendor, 'NVIDIA')
assert.equal(candidate([item], gpu, 32).name, 'Example')
const options = [25,31,26,27].map((fps,i)=>({...item,id:'b'+i,fps}))
assert.deepEqual(shortlist(options,gpu,32).map(r=>r.fps),[31,27,26])
assert.deepEqual(shortlist([...options,{...item,fps:99,vram:12}],gpu,32).map(r=>r.fps),[31,27,26])
assert.equal(shortlist([{...item,crash:1},{...item,minRam:true},{...item,carried:true}],gpu,32).length,0)
assert.equal(shortlist(options,{...gpu,vram:null},32).length,0)
assert.equal(shortlist(initial.rows,gpu,32).every(r=>r.vGap>0),true)
const vendorReport = parseFeed({...report,builds:{test:{...report.builds.test,modes:{off:{
  ...report.builds.test.modes.off, byVendor:{NVIDIA:{reports:21,fps:19},AMD:{reports:19,fps:38}}
}}}}})
assert.equal(shortlist(restoreFeed(vendorReport).rows,gpu,32)[0].fps,19)
assert.equal(shortlist(vendorReport.rows,{...gpu,name:'Radeon'},32)[0].fps,38)
assert.equal(candidate([{ ...item, reports: 2 }], gpu, 32), undefined)
assert.equal(assess({ ...item, status: 'retired' }, gpu, 32), 'archived')
assert.equal(assess(item, gpu, 16), 'ram')
assert.equal(assess(item, { ...gpu, vram: null }, 32), 'unknown')
for (const payload of [
  {},
  { ...report, updated: '9999-12-31' },
  null,
  { ...report, builds: {} },
  { ...report, builds: { x: { ...report.builds.test, name: '<script>' } } },
])
  assert.throws(() => parseFeed(payload))
assert.equal(checksumResult('b'.repeat(64), 'B'.repeat(64)), 'match')
assert.equal(checksumResult('b'.repeat(64), 'b'), 'invalid')
assert.equal(checksumResult('b'.repeat(64), 'a'.repeat(64)), 'mismatch')
console.log('Model PASS: snapshot, ranking, thresholds, missing and malformed data, checksums')
const tracker = p.join(root, 'tracker.cjs')
esbuild.buildSync({
  entryPoints: ['app/tracker.ts'],
  platform: 'node',
  bundle: true,
  external: ['react'],
  outfile: tracker,
})
const { readReports, collect } = require(tracker)
const legacy = (source) => JSON.stringify({ raw: JSON.stringify(report), source })
assert.equal(readReports(legacy('local')).local.rows[0].name, 'Example')
assert.equal(readReports(legacy('portwatch')).live, undefined)
const install = p.join(root, 'install')
run(p.resolve('dist/Setup.exe'), '--self-test', install)
assert.deepEqual(fs.readFileSync(p.join(install, p.basename(exe))), fs.readFileSync(exe))
assert.equal(fs.readdirSync(install).filter((n) => n.endsWith('.bak')).length, 1)
console.log(
  'Installer PASS: extraction in a fresh test directory, repeat install, upgrade, backup and byte match',
)
run(
  csc,
  '/nologo',
  '/target:winexe',
  '/out:' + p.join(root, 'Test Game.exe'),
  p.resolve('tests/Fixture.cs'),
)
run(
  csc,
  '/nologo',
  '/target:exe',
  '/platform:x64',
  '/codepage:65001',
  '/r:System.Web.Extensions.dll', '/r:System.IO.Compression.dll',
  '/main:Probe',
  '/out:' + p.join(root, 'probe.exe'),
  ...['native/Launcher.cs', 'native/Library.cs', 'native/Project.cs', 'native/Updater.cs', 'native/Device.cs', 'tests/Probe.cs'].map((f) => p.resolve(f)),
)
run(p.join(root, 'probe.exe'), root, ...process.argv.slice(2).filter(x => x === '--live-update'||x === '--live-project'),
  ...(process.argv.includes('--project-archive') ? ['--project-archive',p.resolve('dist/verified-asset.zip')] : []))
async function test() {
  const sourceRows = initial.rows.filter((r) => r.status !== 'nominated')
  const basePayload = JSON.stringify({
    updated: initial.updated,
    builds: Object.fromEntries(
      sourceRows.map((r) => [
        r.id,
        {
          ...r,
          byVendor: Object.fromEntries(r.vendor.split(', ').map((v) => [v, { reports: r.reports }])),
          gta: { fps: r.fps, ramGb: r.ram, vramGb: r.vram },
          crashesPerHour: r.crash,
          memoryAtLeast: { ram: !!r.minRam, vram: !!r.minVram },
        },
      ]),
    ),
  })
  const lab = JSON.stringify({
    builds: initial.rows.map((r, i) => ({ ...r, repo: r.repo || 'Example/repo' + i })),
  })
  const calls = []
  const checked = async (action, repo) => {
    if (action === 'feed') return basePayload
    if (action === 'catalog') return lab
    assert.equal(action, 'release')
    calls.push(repo)
    throw Error('unlisted')
  }
  const collected = await collect(checked, {})
  assert.equal(differences(initial, collected.live).length, 0)
  assert.equal(calls.length, 8)
  const again = await collect(checked, readReports(JSON.stringify(collected)))
  assert.equal(calls.length, 16)
  assert.equal(new Set(calls).size, 16)
  assert.equal(again.live.rows.find((r) => r.id === 'vodka').version, 'v0.7.6')
  const limited = await collect(async (action, repo) => {
    if (action === 'release') throw Error('limited')
    return checked(action, repo)
  }, {})
  assert.equal(limited.releaseIssue, true)
  assert.equal(limited.live.rows.length, 108)
  console.log(
    'Tracker PASS: legacy reports, roundtrip, release rotation, GitHub limits and unavailable releases',
  )
  const proc = cp.spawn(exe, ['--test-server', root], { windowsHide: true })
  try {
    const path = p.join(root, 'endpoint.txt')
    for (let i = 0; i < 80 && !fs.existsSync(path); i++) await new Promise((r) => setTimeout(r, 80))
    const url = fs.readFileSync(path, 'utf8').trim(),
      origin = new URL(url).origin
    const post = async (route, body = '', headers = { 'X-VI': '1', Origin: origin }) =>
      fetch(url + route, { method: 'POST', headers, body, signal: AbortSignal.timeout(16000) })
    assert.equal((await fetch(url)).status, 200)
    assert.equal((await fetch(origin + '/state')).status, 403)
    assert.equal((await post('state', '', { 'X-VI': '1', Origin: 'https://invalid.local' })).status, 403)
    assert.equal((await post('state', '', { Origin: origin })).status, 403)
    const state = async () => (await (await post('state')).json()).value
    const device = (await state()).machine
    assert.ok(device.cpu.length && device.ram > 0 && device.disks.length)
    const prefs = JSON.stringify({ fa: true, stars: ['Example', 'فارسی'] })
    await post('prefs', prefs)
    assert.equal((await state()).prefs, prefs)
    await post('cache', JSON.stringify(report))
    assert.equal((await (await post('release', 'invalid/path/extra')).json()).error, 'invalid')
    assert.equal((await (await post('install-update', 'v9.9.9')).json()).error, 'test-mode')
    // The test suite runs offline unless a live smoke check is requested.
    if (process.argv.includes('--live')) {
      await post('catalog')
        .then((r) => r.json())
        .then((data) =>
          console.log('Catalog:', data.ok ? parseCatalog(JSON.parse(data.value)).size : data.error),
        )
      await post('feed')
        .then((r) => r.json())
        .then((data) =>
          console.log(
            'Live source:',
            data.ok
              ? 'received ' + parseFeed(JSON.parse(data.value)).rows.length + ' entries'
              : data.error,
          ),
        )
    }
    assert.equal((await state()).cache, JSON.stringify(report))
    console.log(
      'Server PASS: HTML, invalid token, cross-origin rejection, device scan, SQLite roundtrip and retained cache',
    )
  } finally {
    proc.kill()
  }
}
test().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
