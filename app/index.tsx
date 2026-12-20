import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Stage, rank, assess, vendorOf, shortlist, prettyName, checksumResult, Build, Machine } from './model'
import { useTracker } from './tracker'
import { TrackerPanel, stageLabel, SyncStatus } from './TrackerPanel'
import icons from '../dist/icons.json'
import { GameShelf, Game } from './GameShelf'

declare const APP_VERSION: string
const appName = 'VI Smart Launcher · v' + APP_VERSION

function Credit() {
  return (
    <span className="credit" lang="en" dir="ltr">
      Designed and created by <strong>Edmond</strong>
    </span>
  )
}

type IconName = keyof typeof icons
function I({ n, s = 18, cls = '' }: { n: IconName; s?: number; cls?: string }) {
  return (
    <svg
      className={cls}
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {icons[n].map(([el, p], i) => React.createElement(el as string, { ...(p as object), key: i }))}
    </svg>
  )
}
function Mark() {
  return (
    <svg viewBox="3 12 59 41" width="48" height="37" fill="none" aria-label="VI">
      <defs>
        <linearGradient id="l" x2=".28" y2="1">
          <stop stopColor="#ffba6c" />
          <stop offset=".54" stopColor="#ff7184" />
          <stop offset="1" stopColor="#c36aff" />
        </linearGradient>
      </defs>
      <path fill="url(#l)" d="M5 14h10l10 24 11-24h10L29 51h-9ZM50 14h10L44 51H34Z" />
    </svg>
  )
}
type Saved = { path: string; hash: string }
type Prefs = { fa: boolean; auto: boolean; updates: boolean; gpu: string; drive: string; stars: string[] }
const def: Prefs = { fa: true, auto: true, updates: true, gpu: '', drive: '', stars: [] }
type Upgrade = { tag: string; hash: string; size: number }
const names: IconName[] = ['LayoutGrid', 'GitCompareArrows', 'Cpu', 'ShieldCheck', 'Gamepad2']
const empty: Machine = { cpu: '—', threads: 0, ram: 0, os: '—', gpus: [], disks: [] }
async function request(action: string, body = '') {
  const r = await fetch(action, {
    method: 'POST',
    keepalive: action === 'prefs',
    headers: { 'X-VI': '1', 'Content-Type': 'text/plain;charset=UTF-8' },
    body,
  })
  if (!r.ok) throw Error('offline')
  const reply = await r.json()
  if (!reply.ok) throw Error(reply.error)
  return reply.value
}
function opts(txt: string) {
  try {
    return JSON.parse(txt) || {}
  } catch {
    return {}
  }
}
function Badge({ b }: { b: Build }) {
  let id = b.name.toLowerCase(),
    k = id.includes('larp') ? 'L' : id.charAt(0).toUpperCase()
  let color = k === 'L' ? '#ff8b79' : k === 'V' ? '#b49aff' : k === 'M' ? '#73ded5' : '#84b9ff'
  return (
    <span className="emblem" style={{ color, background: color + '17', borderColor: color + '25' }}>
      {k}
    </span>
  )
}
const gb = (v: number | null | undefined, min = false) =>
  v == null ? '—' : (min ? '≥ ' : '') + v + ' GB'
const slim = (v: string) =>
  v
    .replace(/NVIDIA GeForce |AMD Radeon\(TM\) |Intel\(R\) /, '')
    .replace('(R)', '')
    .trim()
const shortPath = (s: Saved) => s.path.split('\\').pop()
function App() {
  const [prefs, setP] = useState<Prefs>(def),
    [ready, readySet] = useState(false),
    [machine, setMachine] = useState<Machine>(empty)
  const [page, go] = useState(0),
    [modal, show] = useState(''),
    [stageFilter, setStageFilter] = useState<Stage | 'all' | 'new'>('all')
  const tracker = useTracker(request, ready, prefs.auto)
  const { feed, src, refresh } = tracker
  const [games, setGames] = useState<Game[]>([]),
    game = games[0],
    [file, setFile] = useState<Saved | null>(null),
    [expected, expect] = useState(''),
    [av, setAv] = useState<number | null>(null)
  const [project,setProject] = useState<{id:string;label:string;hash:string} | null>(null)
  const [toast, notify] = useState(''),
    [busy, wait] = useState(''),
    [filter, setFilter] = useState('all'),
    [query, search] = useState(''),
    [minFps, setMinFps] = useState(-1),
    [minReports, setMinReports] = useState(0),
    [order, sort] = useState('fit')
  const [a, setA] = useState(''),
    [b, setB] = useState(''),
    [offline, down] = useState(false)
  const upload = useRef<HTMLInputElement>(null),
    timer = useRef<number>(),
    dialog = useRef<HTMLDialogElement>(null)
  const fa = prefs.fa,
    tr = (p: string, e: string) => (fa ? p : e)
  const infoTitle = tr('اطلاعات برنامه و منابع', 'Info & sources')
  const tt = [
    tr('خانه', 'Overview'),
    tr('پروژه‌ها', 'Projects'),
    tr('سیستم من', 'My system'),
    tr('بررسی فایل', 'File check'),
    tr('نسخه‌ها', 'Builds'),
  ]
  const errors: Record<string, string> = {
    'package-invalid': tr('فایل دانلودشده تأیید نشد. نصب متوقف شد.', 'Download verification failed. Nothing was installed.'),
    'no-package': tr('بستهٔ نصب تأییدشده موجود نیست.', 'No approved package is available.'),
    playing: tr('ابتدا بازی را ببند.', 'Close the running game first.'),
    image: tr('تصویر محلی کوچک‌تر از ۱۲ مگابایت انتخاب کن.', 'Choose a local image under 12 MB.'),
    offline: tr(
      'دریافت اطلاعات ممکن نشد. داده‌های قبلی حفظ شد.',
      'Source unavailable. Your previous data is still here.',
    ),
    busy: tr(
      'دریافت گزارش هنوز تمام نشده. کمی بعد دوباره امتحان کن.',
      'An update is in progress. Try again shortly.',
    ),
    save: tr('ذخیرهٔ گزارش ممکن نشد.', 'Could not save this report.'),
    local: tr('یک فایل عادی روی درایو محلی انتخاب کن.', 'Choose a regular file on a local drive.'),
    changed: tr(
      'فایل تغییر کرده و اجرا نشد. دوباره بررسی و انتخابش کن.',
      'File changed. Launch blocked. Review it before adding it again.',
    ),
    missing: tr('فایل پیدا نشد. دوباره انتخابش کن.', 'File missing. Choose it again.'),
    format: tr(
      'این فایل با قالب PortWatch مطابقت ندارد.',
      'This is not a valid PortWatch community file.',
    ),
    'no-defender': tr('اسکنر Microsoft Defender پیدا نشد.', 'Microsoft Defender scanner was not found.'),
    timeout: tr(
      'زمان بررسی تمام شد. نتیجه را در Windows Security ببین.',
      'Scan timed out. Check Windows Security for the result.',
    ),
    stale: tr(
      'گزارش دریافتی قدیمی‌تر است. داده‌های قبلی حفظ شد.',
      'Older report ignored. Existing data kept.',
    ),
    'test-mode': tr('این قابلیت فقط در نسخهٔ عادی فعال است.', 'Available in the regular desktop build.'),
  }
  function tell(t: string) {
    notify(t)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => notify(''), 5500)
  }
  const saving = useRef(Promise.resolve())
  const [upgrade, setUpgrade] = useState<Upgrade | null>(null)
  const [updateState, setUpdateState] = useState<
    'idle' | 'checking' | 'current' | 'failed' | 'invalid' | 'installing' | 'opened'
  >('idle')
  const installing = updateState === 'installing'
  async function checkLauncher() {
    setUpdateState('checking')
    setUpgrade(null)
    try {
      const release: Upgrade | null = await request('check-update')
      setUpgrade(release)
      setUpdateState(release ? 'idle' : 'current')
    } catch (e) {
      setUpdateState(e instanceof Error && e.message === 'update-invalid' ? 'invalid' : 'failed')
    }
  }
  useEffect(() => {
    if (ready && prefs.updates) void checkLauncher()
  }, [ready, prefs.updates])
  async function installLauncher() {
    if (!upgrade || busy || installing) return
    setUpdateState('installing')
    try {
      await saving.current
      await request('install-update', upgrade.tag + '|' + upgrade.hash)
      setUpdateState('opened')
    } catch (e) {
      setUpgrade(null)
      setUpdateState(e instanceof Error && e.message === 'update-invalid' ? 'invalid' : 'failed')
    }
  }
  function update(delta: Partial<Prefs>) {
    const next = { ...prefs, ...delta }
    if (next.fa !== prefs.fa) notify('')
    setP(next)
    saving.current = saving.current
      .then(() => request('prefs', JSON.stringify(next)))
      .catch(() => tell(tr('ذخیرهٔ تنظیمات ممکن نشد.', 'Could not save preferences.')))
  }
  function move(p: number) {
    go(p)
    show('')
    window.scrollTo(0, 0)
  }
  function clearFilters() {
    setStageFilter('all')
    setA('')
    setB('')
    setFilter('all')
    setMinFps(-1)
    setMinReports(0)
    search('')
  }
  async function task(key: string, fn: () => Promise<void>) {
    if (busy) return
    wait(key)
    try {
      await fn()
    } catch (err: any) {
      tell(
        errors[err.message] ||
          tr(
            'عملیات انجام نشد. دسترسی فایل و اتصال برنامه را بررسی کن.',
            'Operation failed. Check file access and launcher connection.',
          ),
      )
    } finally {
      wait('')
    }
  }
  useEffect(() => {
    let active = true
    request('state')
      .then((data) => {
        if (!active) return
        const pp = opts(data.prefs)
        const user: Prefs = {
          fa: pp.fa !== false,
          auto: pp.auto !== false,
          updates: typeof pp.updates === 'boolean' ? pp.updates : pp.auto !== false,
          gpu: typeof pp.gpu === 'string' ? pp.gpu : '',
          drive: typeof pp.drive === 'string' ? pp.drive : '',
          stars: Array.isArray(pp.stars) ? pp.stars.filter((v: any) => typeof v === 'string') : [],
        }
        setP(user)
        setMachine(data.machine)
        setGames(data.games || [])
        setProject(data.project || null)
        tracker.load(data.cache)
        readySet(true)
      })
      .catch(() => down(true))
    const id = window.setInterval(() => {
      request('ping')
        .then(() => down(false))
        .catch(() => down(true))
    }, 20000)
    return () => {
      active = false
      clearInterval(id)
    }
  }, [])
  useEffect(() => {
    document.documentElement.dir = fa ? 'rtl' : 'ltr'
    document.documentElement.lang = fa ? 'fa' : 'en'
  }, [fa])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
    else dialog.current?.close()
  }, [modal, installing])
  const gpu = machine.gpus.find((g) => g.name === prefs.gpu) || machine.gpus[0]
  const drive =
    machine.disks.find((d) => d.id === prefs.drive) ||
    machine.disks.slice().sort((x, y) => y.free - x.free)[0]
  const ranked = rank(feed.rows, gpu, machine.ram)
  // Every overview pick must offer an actionable source. Keep all other rows in Projects.
  const picks = shortlist(feed.rows.filter(b => b.repo || b.id === 'vodka'), gpu, machine.ram)
  const best = picks.find(row => !row.gap)?.b
  const fresh = new Set(tracker.changes.filter((c) => c.kind === 'new').map((c) => c.id))
  const starred = (x: Build) => prefs.stars.includes('id:' + x.id) || prefs.stars.includes(x.name)
  const all = ranked.filter(
    (x) =>
      (minFps < 0 || (x.fps !== null && x.fps >= minFps)) &&
      x.reports >= minReports &&
      (stageFilter === 'all' || (stageFilter === 'new' ? fresh.has(x.id) : x.status === stageFilter)) &&
      [prettyName(x), x.name, x.id, x.vendor, x.version]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === 'all' ||
        (filter === 'star'
          ? starred(x)
          : filter === 'fit'
            ? assess(x, gpu, machine.ram) === 'within'
            : x.vendor.includes(filter))),
  )
  if (order === 'fps') all.sort((a, b) => (b.fps || 0) - (a.fps || 0))
  if (order === 'mem') all.sort((a, b) => (a.vram ?? 1000) - (b.vram ?? 1000))
  if (order === 'reports') all.sort((a, b) => b.reports - a.reports)
  const first = ranked.find((x) => x.id === a) || ranked[0],
    second = ranked.find((x) => x.id === b && x !== first) || ranked.find((x) => x !== first)
  const outcome = {
    within: tr('در محدودهٔ حافظه', 'Within memory'),
    unknown: tr('داده ناکافی', 'Limited data'),
    vendor: tr('گرافیک متفاوت', 'Other GPU'),
    vram: tr('مصرف بیشتر VRAM', 'High VRAM'),
    ram: tr('رم بیشتر', 'High RAM'),
    archived: tr('بایگانی', 'Retired'),
  }
  const stat = (x: Build) => {
    const key = assess(x, gpu, machine.ram)
    const gap = key === 'vram' && gpu?.vram && x.vram ? Math.round((x.vram - gpu.vram) * 10) / 10 : 0
    return (
      <span className={'status ' + key}>
        <i />
        {gap ? <bdi dir="ltr">VRAM +{gap} GB</bdi> : outcome[key]}
      </span>
    )
  }
  const arrow = fa ? 'ChevronLeft' : 'ChevronRight'
  const settings = tr('تنظیمات', 'Settings'),
    compare = tr('مقایسه', 'Compare'),
    verify = tr('انتخاب فایل', 'Choose file')
  const sourceName =
    src === 'snapshot'
      ? tr('گزارش ذخیره‌شده', 'Snapshot')
      : src === 'local'
        ? tr('فایل واردشده', 'Imported')
        : tracker.online
          ? 'PortWatch'
          : tr('آخرین گزارش ذخیره‌شده', 'Saved report')
  const sync = tr('به‌روزرسانی داده‌ها', 'Refresh data')
  const syncNow = () => {
    notify('')
    return refresh()
  }
  const scan = tr('اسکن دوباره', 'Rescan')
  const warning = tr(
    'این اعداد مربوط به تست‌های کاربران هستند. مصرف حافظه حداقل موردنیاز نیست و FPS سیستم تو را پیش‌بینی نمی‌کند.',
    'Community results only. Memory use is not a minimum requirement. FPS is not a prediction for your PC.',
  )
  const meta = tr('پروژه‌های غیررسمی GTA VI', 'GTA VI community projects')
  const tracking = games.some(g => g.pid > 0)
  const projectBuild = feed.rows.find(b => b.id === 'vodka')
  const installedProject = games.find(g => g.hash === project?.hash)
  const projectVram = projectBuild?.vram
  const projectRam = projectBuild?.ram
  const projectActive = src !== 'local' && projectBuild?.status === 'testing' && !projectBuild.carried
  function sourceLink(b:Build, compact=false) {
    const url = b.id==='vodka' ? 'https://github.com/skuza-oss/vodka/releases/tag/v0.8.1'
      : b.repo ? 'https://github.com/'+b.repo : undefined
    const label = tr('منبع پروژه','Project source')
    return url ? <a href={url} target="_blank" rel="noopener noreferrer" className="sourceJump"
      title={url} aria-label={label+' '+prettyName(b)}>
      {!compact && tr('گیت‌هاب','GitHub')} <I n="ArrowUpRight" s={16}/>
    </a> : compact ? null : <small>{tr('منبع ثبت نشده','No source listed')}</small>
  }
  useEffect(() => {
    if (!ready || busy || installing || updateState === 'opened' || (!tracking && page !== 4)) return
    let active = true
    const timer = window.setInterval(async () => {
      if (document.hidden) return
      try {
        const rows = await request('library')
        if (active) setGames(rows)
      } catch {}
    }, 5000)
    return () => {active = false; clearInterval(timer)}
  }, [ready, tracking, busy, page, installing, updateState])
  const libraryAction = (key:string, body:string, done?:(data:any)=>void) =>
    task(key, async () => {
      const target = games.find(g => g.id === body)
      if (key === 'launch' && target?.confirmLaunch &&
          !window.confirm(tr('اجرای بازی؟','Launch this build?') + '\n' + target.name + '\n' + target.path)) return
      const data = await request(key,body)
      if (data == null) return
      if (key !== 'folder') setGames(data)
      done?.(data)
    })
  const [matches, setMatches] = useState<string[]>([])
  const [scanStatus, setScanStatus] = useState<'pending'|'done'|'error'>('pending')
  const detectVI = async () => {
    setScanStatus('pending')
    setMatches([])
    try {
      setMatches(await request('detect-vi'))
      setScanStatus('done')
    } catch { setScanStatus('error') }
  }
  useEffect(() => { if (ready) void detectVI() }, [ready])
  const candidates = matches.filter(path => !games.some(g => g.path.toLowerCase() === path.toLowerCase()))
  const detection = <section className="viDetect">
    <div className="group">
      <strong>{tr('تشخیص خودکار GTA VI','GTA VI auto-detect')}</strong>
      <button className="btn small" disabled={!!busy || scanStatus==='pending'} onClick={detectVI}>
        <I n="Search"/>{tr('جست‌وجوی دوباره','Rescan folders')}
      </button>
    </div>
    <p className="foot" role="status">{scanStatus==='pending'
      ? tr('در حال بررسی مسیرهای رایج بازی…','Checking common game folders…')
      : scanStatus==='error' ? tr('جست‌وجو انجام نشد. فایل را دستی انتخاب کن.','Scan failed. Choose an EXE manually.')
      : candidates.length ? tr('نام فایل به‌تنهایی معتبر بودن آن را ثابت نمی‌کند. فقط مسیر مورد اعتماد خودت را ذخیره کن.','A matching name does not verify the file. Save only a path you trust.')
      : tr('در مسیرهای رایج نسخهٔ جدیدی پیدا نشد. می‌تونی فایل را دستی انتخاب کنی.','No new builds in common folders. You can choose an EXE manually.')}</p>
    {candidates.map(path=><div className="viMatch" key={path}>
      <bdi dir="ltr">{path}</bdi>
      <button className="btn small" disabled={!!busy} onClick={()=>libraryAction('save-vi',path,()=>{
        show('')
        tell(tr('مسیر و اثر انگشت فایل ذخیره شد.','Saved local path and fingerprint.'))
      })}>{tr('ذخیرهٔ مسیر','Save path')}</button>
    </div>)}
  </section>
  const chooseGame = () =>
    task('add', async () => {
      const v = await request('add')
      if (v) {
        setGames(v)
        show('')
        tell(tr('فایل و اثر انگشت آن ذخیره شد.', 'Saved local path and fingerprint.'))
      }
    })
  const rescan = () =>
    task('scan', async () => {
      setMachine(await request('scan'))
      tell(tr('مشخصات سیستم به‌روز شد.', 'Hardware scan complete.'))
    })
  const openPair = (x?: Build) => {
    setA((x || ranked[0]).id)
    setB(ranked.find((v) => v !== (x || ranked[0]))?.id || '')
    show('compare')
  }
  const iconBtn = (icon: IconName, label: string, click: () => void, spin = false) => (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      onClick={click}
      disabled={spin}
    >
      <I n={icon} cls={spin ? 'spin' : ''} />
    </button>
  )
  const star = (x: Build) => {
    const on = starred(x),
      lbl = on ? tr('حذف از علاقه‌مندی‌ها', 'Unstar') : tr('افزودن به علاقه‌مندی‌ها', 'Star')
    return (
      <button
        className={'icon ' + (on ? 'saved' : '')}
        title={lbl}
        aria-label={lbl + ' ' + x.name}
        onClick={() =>
          update({
            stars: on
              ? prefs.stars.filter((s) => s !== x.name && s !== 'id:' + x.id)
              : [...prefs.stars.slice(-35), 'id:' + x.id],
          })
        }
      >
        <I n="Star" s={16} />
      </button>
    )
  }
  const cards: [IconName, string, string, string][] = [
    [
      'Gpu',
      tr('کارت گرافیک', 'Graphics'),
      gpu ? slim(gpu.name) : '—',
      gpu?.vram ? gb(gpu.vram) + ' VRAM' : tr('حافظه نامشخص', 'VRAM unknown'),
    ],
    [
      'Cpu',
      tr('پردازنده', 'Processor'),
      machine.cpu.replace('Intel Core ', '').replace('AMD Ryzen ', 'Ryzen '),
      machine.threads + ' ' + tr('رشته', 'threads'),
    ],
    [
      'MemoryStick',
      tr('حافظه سیستم', 'Memory'),
      machine.ram ? gb(machine.ram) : '—',
      tr('رم قابل استفاده', 'Usable RAM'),
    ],
    [
      'HardDrive',
      tr('فضای خالی', 'Free space'),
      drive ? gb(drive.free) : '—',
      drive ? drive.id + ' / ' + gb(drive.total) : '—',
    ],
  ]
  const strip = (
    <div className="strip panel">
      {cards.map(([n, t, v, h], i) => (
        <button className="spec" onClick={() => move(2)} key={n}>
          <I n={n} s={23} />
          <div>
            <small>{t}</small>
            <strong dir="ltr" title={v}>
              {v}
            </strong>
            <small dir={i === 1 || i === 2 ? 'auto' : 'ltr'}>{h}</small>
          </div>
        </button>
      ))}
      {page === 0 && iconBtn('RefreshCw', scan, rescan, busy === 'scan')}
    </div>
  )
  const tools = (
    <div className="flex items-center gap-2">
      {iconBtn('RefreshCw', sync, syncNow, tracker.fetching)}
      <button className="btn small" onClick={() => openPair()}>
        <I n="GitCompareArrows" s={16} />
        {compare}
      </button>
    </div>
  )
  const info = (
    <button className="source" onClick={() => show('source')}>
      <I n="Database" s={13} />
      {sourceName} <bdi>{feed.date}</bdi>
      {tracker.error && <I n="TriangleAlert" s={13} />}
      <I n="Info" s={13} />
    </button>
  )
  const table = (rows: Build[]) => (
    <div className={'panel tableBox' + (page === 1 ? ' expandedTable' : '')}>
      <table>
        <thead>
          <tr>
            <th>{tr('پروژه', 'Project')}</th>
            <th>{tr('گرافیک تست', 'Test GPU')}</th>
            <th>FPS</th>
            <th>VRAM</th>
            {page === 1 && (
              <>
                <th>RAM</th>
                <th>{tr('کرش در ساعت', 'Crashes / h')}</th>
              </>
            )}
            <th>{tr('گزارش‌ها', 'Reports')}</th>
            <th>{tr('مقایسه با سیستم', 'Hardware check')}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td>
                <div className="flex items-center gap-2">
                  {star(x)}
                  <button className="project" onClick={() => openPair(x)}>
                    <Badge b={x} />
                    <span className="projectText">
                      <bdi title={x.id}>{prettyName(x)}</bdi>
                      {page === 1 && (
                        <small data-stage={x.status}>
                          {stageLabel(x.status, tr)}
                          {x.version && (
                            <>
                              {' '}
                              ·{' '}
                              <bdi dir="ltr" title={x.published}>
                                {x.version}
                              </bdi>
                            </>
                          )}
                          {x.carried && tr(' · قبلی', ' · Saved')}
                          {fresh.has(x.id) && tr(' · جدید', ' · New')}
                        </small>
                      )}
                    </span>
                  </button>
                  {sourceLink(x,true)}
                </div>
              </td>
              <td>{x.vendor === 'Mixed' ? tr('متنوع یا نامشخص', 'Mixed / unknown') : x.vendor}</td>
              <td>
                <div className="score" dir="ltr">
                  {x.fps?.toFixed(1) || '—'}
                  <span>
                    <i
                      style={{
                        width:
                          Math.min(
                            100,
                            ((x.fps || 0) / Math.max(30, ...rows.map((v) => v.fps || 0))) * 100,
                          ) + '%',
                      }}
                    />
                  </span>
                </div>
              </td>
              <td dir="ltr">
                <bdi>{gb(x.vram, x.minVram)}</bdi>
              </td>
              {page === 1 && (
                <>
                  <td dir="ltr">{gb(x.ram, x.minRam)}</td>
                  <td dir="ltr">{x.crash ?? '—'}</td>
                </>
              )}
              <td>{x.reports.toLocaleString('en-US')}</td>
              <td>{stat(x)}</td>
              <td>{iconBtn(arrow, compare + ' ' + x.name, () => openPair(x))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <div className="placeholder">
          <p>{tr('پروژه‌ای با این فیلتر پیدا نشد.', 'No projects match these filters.')}</p>
          <button
            className="btn"
            onClick={() => {
              clearFilters()
            }}
          >
            {tr('پاک کردن فیلترها', 'Clear filters')}
          </button>
        </div>
      )}
    </div>
  )
  const advise = best ? (
    <>
      <I n="Zap" />
      <span>
        {tr('برای بررسی بیشتر', 'Worth comparing')} <bdi>{prettyName(best)}</bdi> ·{' '}
        {tr(
          'مصرف حافظه در محدودهٔ سیستم و حداقل ۲۰ گزارش.',
          'Within your memory capacity with 20+ reports.',
        )}
      </span>
    </>
  ) : (
    <>
      <I n="Info" />
      <span>
        {tr(
          'برای این سخت‌افزار، شواهد کافی برای پیشنهاد یک پروژه نداریم.',
          'No project has enough matching evidence for a recommendation.',
        )}
      </span>
    </>
  )
  const gameLabel = game ? tr('اجرا', 'Launch') : tr('افزودن نسخه', 'Add local build')
  const check = checksumResult(file?.hash || '', expected)
  const checks = {
    blank: '',
    invalid: tr('هش باید ۶۴ رقم هگزادسیمال باشد.', 'Enter 64 hexadecimal characters.'),
    match: tr('دو هش یکسان هستند.', 'Hashes match.'),
    mismatch: tr('هش‌ها متفاوت‌اند. فایل را اجرا نکن.', 'Hashes differ. Do not run this file.'),
  }
  const selectRow = (x: Build, i: number) => (
    <select
      value={x.id}
      aria-label={compare + ' ' + i}
      dir="ltr"
      onChange={(e) => {
        const val = e.target.value
        if (i === 1) {
          if (val === second?.id) setB(first.id)
          setA(val)
        } else {
          if (val === first.id && second) setA(second.id)
          setB(val)
        }
      }}
    >
      {ranked.map((o) => (
        <option key={o.id} value={o.id}>
          {prettyName(o)}
        </option>
      ))}
    </select>
  )
  const metrics: [string, (x: Build) => React.ReactNode][] = [
    [tr('وضعیت پروژه', 'Project status'), (x) => stageLabel(x.status, tr)],
    [tr('نسخهٔ GitHub', 'GitHub release'), (x) => x.version || '—'],
    [tr('انتشار نسخه (UTC)', 'Released (UTC)'), (x) => x.published?.slice(0, 10) || '—'],
    ['GPU', (x) => (x.vendor === 'Mixed' ? tr('متنوع یا نامشخص', 'Mixed / unknown') : x.vendor)],
    [
      tr('رهگیری پرتو', 'Ray tracing'),
      (x) => (x.rt === 'on' ? tr('روشن', 'On') : x.rt === 'off' ? tr('خاموش', 'Off') : '—'),
    ],
    ['FPS', (x) => x.fps?.toFixed(1) || '—'],
    ['VRAM', (x) => gb(x.vram, x.minVram)],
    ['RAM', (x) => gb(x.ram, x.minRam)],
    [tr('گزارش‌ها', 'Reports'), (x) => x.reports],
    [tr('کرش در ساعت', 'Crashes / hour'), (x) => x.crash ?? '—'],
    [tr('وضعیت', 'Assessment'), stat],
  ]
  if (installing || updateState === 'opened')
    return (
      <section className="splash" role="status">
        <Mark />
        <h2>VI Smart Launcher <bdi>{upgrade?.tag}</bdi></h2>
        <p>{installing
          ? tr('در حال دانلود و بررسی نصاب… این پنجره را باز نگه دار.', 'Downloading and verifying Setup.exe… Keep this window open.')
          : tr('نصاب باز شد. این پنجره را ببند و نصب را در پنجرهٔ Setup ادامه بده.', 'Setup opened. Close this window and finish the update in Setup.')}</p>
      </section>
    )
  if (!ready)
    return (
      <section className="splash">
        <Mark />
        <h2>VI Smart Launcher</h2>
        <p>
          {offline
            ? tr('اتصال محلی قطع شد. برنامه را دوباره باز کن.', 'Local session ended. Reopen the app.')
            : tr('در حال بررسی سیستم…', 'Scanning hardware…')}
        </p>
      </section>
    )
  return (
    <>
      <header>
        <div className="wrap top flex items-center justify-between">
          <button className="wordmark" onClick={() => move(0)} dir="ltr">
            <Mark />
            <span>
              SMART
              <br />
              LAUNCHER
            </span>
          </button>
          <nav>
            {tt.map((t, i) => (
              <button key={i} className={page === i ? 'active' : ''} onClick={() => move(i)}>
                <I n={names[i]} s={17} />
                {t}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              className="lang"
              onClick={() => update({ fa: !fa })}
              title={tr('تغییر زبان به انگلیسی', 'Switch to Persian')}
            >
              <I n="Languages" s={17} />
              <span lang={fa ? 'en' : 'fa'}>{fa ? 'English' : 'فارسی'}</span>
            </button>
            {iconBtn('Settings2', settings, () => show('prefs'))}
          </div>
        </div>
      </header>
      <div className="wrap body">
        {upgrade && (
          <div className="advice line">
            <span>{tr('نسخهٔ جدید لانچر آماده است', 'Launcher update available')} <bdi>{upgrade.tag}</bdi></span>
            <button className="btn small" onClick={() => show('prefs')}>
              {tr('مشاهدهٔ آپدیت', 'Review update')}
            </button>
          </div>
        )}
        {offline && (
          <div className="advice">
            {tr(
              'ارتباط با لانچر قطع شده. برنامه را دوباره باز کن.',
              'Local session disconnected. Reopen the launcher.',
            )}
          </div>
        )}
        {page === 0 && (
          <>
            <section className="hero">
              <div className="coast" />
              <div className="heroText">
                <div className="eyebrow">
                  <span className="dot" /> {tr('لانچر مستقل ویندوز', 'Independent PC launcher')}
                </div>
                <h1 dir="ltr">
                  Grand Theft Auto <em>VI</em>
                </h1>
                <p>
                  {game ? (
                    <bdi title={game.path}>{game.name}</bdi>
                  ) : (
                    candidates.length ? tr('مسیرهای احتمالی GTA VI پیدا شد. برای بررسی، افزودن نسخه را بزن.', 'Possible GTA VI builds found. Select Add local build to review.') : tr(
                      'فایل اجرایی نسخهٔ نصب‌شدهٔ GTA VI رو انتخاب کن.',
                      'Select your local GTA VI executable.',
                    )
                  )}
                </p>
                <div className="actions flex items-center gap-3">
                  <button
                    className="btn primary"
                    disabled={!!busy || !!game?.pid}
                    onClick={() =>
                      game
                        ? libraryAction('launch', game.id, () => {
                            tell(tr('درخواست اجرا ارسال شد.', 'Launch requested.'))
                          })
                        : show('game')
                    }
                  >
                    <I n={game ? 'Play' : 'FolderPlus'} />
                    {busy === 'launch' ? tr('بررسی فایل…', 'Verifying…') : gameLabel}
                  </button>
                  <button className="btn glass" onClick={() => move(1)}>
                    {tr('مشاهدهٔ پروژه‌ها', 'Browse projects')}
                    <I n={arrow} s={16} />
                  </button>
                  {game &&
                    iconBtn('SlidersHorizontal', tr('مدیریت بازی', 'Manage game'), () => show('game'))}
                </div>
              </div>
            </section>
            {strip}
            <section>
              <div className="line">
                <div className="group">
                  <h2>{best ? tr('پیشنهادها برای سیستم تو', 'Top picks for your PC')
                    : picks.length ? tr('نزدیک‌ترین گزینه‌ها برای مقایسه', 'Closest comparisons')
                    : tr('پیشنهاد پروژه', 'Project recommendations')}</h2>
                  {info}
                </div>
                <button className="more" onClick={() => move(1)}>
                  {tr('همهٔ پروژه‌ها', 'View all')} ({ranked.length})<I n={arrow} s={16} />
                </button>
              </div>
              {!picks.length && <div className="advice">{advise}</div>}
              {!!picks.length && <>
                <p className="foot">
                  <bdi>{gpu.name} · {gpu.vram} GB VRAM · {machine.ram} GB RAM</bdi> · <bdi>{feed.date}</bdi>
                  <br />
                  {best ? tr('به‌ترتیب FPS گزارش‌شده، سپس کرش کمتر و تعداد گزارش بیشتر.','Ranked by reported FPS, then fewer crashes and more reports.')
                    : tr('هیچ گزینه‌ای با حافظهٔ فعلی تطابق ندارد. این موارد فقط برای مقایسه‌اند.','No match within your memory capacity. These projects are shown for comparison only.')}
                </p>
                <div className="pickGrid">
                  {picks.map(({b,fps,vendor,reports,crash,vGap,rGap,gap},i)=>{
                    return <article className="panel pick" key={b.id}>
                      <div className="line"><strong><bdi>{prettyName(b)}</bdi></strong>
                        {!gap && <bdi className="pickRank">#{i+1}</bdi>}
                      </div>
                      <div className="pickFps"><bdi>{fps.toFixed(1)} FPS</bdi>
                        <small>{vendor || tr('کل گزارش‌ها','Overall')} · {reports} {tr('گزارش','reports')}</small>
                      </div>
                      <p dir="ltr">VRAM {b.vram} GB · RAM {b.ram} GB</p>
                      <p>{tr('کرش در ساعت','Crashes per hour')} · {crash}</p>
                      {gap ? <strong className="shortage">{tr('بیشتر از ظرفیت','Over capacity')} <bdi>{[
                        vGap>0 && 'VRAM +'+vGap.toFixed(1)+' GB', rGap>0 && 'RAM +'+rGap.toFixed(1)+' GB'
                      ].filter(Boolean).join(' · ')}</bdi></strong>
                      : <strong className="withinPick">{tr('در محدودهٔ حافظه','Within memory limits')}</strong>}
                      <div className="group">
                        <button className="btn small" onClick={()=>openPair(b)}>{compare}</button>
                        {sourceLink(b)}
                      </div>
                    </article>
                  })}
                </div>
              </>}
              <p className="foot">{warning}</p>
              {project && <section className="panel directProject">
                <div>
                  <small>{tr('نصب مستقیم برای ویندوز','Direct install for Windows x64')}</small>
                  <h3 dir="ltr">{project.label} · 23.7 MB</h3>
                  <p>{tr('فقط لانچر و ابزار سازگاری نصب می‌شوند. در اولین اجرا پوشهٔ بازی خودت را انتخاب کن.',
                    'Installs the compatibility layer and launcher only. Select your own game folder on first use.')}</p>
                  {vendorOf(gpu?.name)!=='NVIDIA' && <p className="shortage">{tr('پشتیبانی AMD آزمایشی است. سازگاری Intel تأیید نشده.','AMD support is experimental. Intel compatibility is unconfirmed.')}</p>}
                  {gpu?.vram && projectVram && projectVram>gpu.vram ?
                    <p className="shortage">{tr('مصرف گزارش‌شده بالاتر از حافظهٔ کارت توست','Reported usage exceeds your GPU capacity')} · <bdi>VRAM +{(projectVram-gpu.vram).toFixed(1)} GB</bdi></p> : null}
                  {projectRam && projectRam>machine.ram ? <p className="shortage">RAM +{(projectRam-machine.ram).toFixed(1)} GB</p> : null}
                  {!projectActive && !installedProject && <p>{tr('این پروژه در گزارش فعال نیست.','This project is not active in this report.')}</p>}
                </div>
                <div className="group">
                  <a className="sourceJump" target="_blank" rel="noopener noreferrer" href="https://github.com/skuza-oss/vodka/releases/tag/v0.8.1">GitHub <I n="ArrowUpRight" s={16}/></a>
                  {installedProject ?
                    <button className="btn primary" disabled={!!busy||!!installedProject.pid}
                      onClick={()=>libraryAction('launch',installedProject.id)}><I n="Play"/>{tr('اجرای VODKA','Open VODKA')}</button> :
                    <button className="btn primary" disabled={!!busy||!projectActive}
                      onClick={()=>libraryAction('install-project',project.id)}><I n="CloudDownload"/>
                      {busy==='install-project'?tr('در حال نصب…','Installing…'):tr('نصب','Install')}</button>}
                </div>
              </section>}
            </section>
          </>
        )}
        {page === 1 && (
          <>
            <div className="line">
              <div className="group">
                <h2>{meta}</h2>
                {info}
              </div>
              {tools}
            </div>
            <TrackerPanel
              tr={tr}
              t={tracker}
              auto={prefs.auto}
              setAuto={(auto) => update({ auto })}
              stage={stageFilter}
              setStage={setStageFilter}
              fresh={fresh}
            />
            <div className="advice">{advise}</div>
            <div className="filters">
              <label>
                <I n="Search" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder={tr('جست‌وجوی پروژه…', 'Search projects…')}
                />
              </label>
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                aria-label={tr('فیلتر', 'Filter')}
              >
                <option value="all">{tr('همهٔ پروژه‌ها', 'All projects')}</option>
                <option value="star">{tr('علاقه‌مندی‌ها', 'Favorites')}</option>
                <option value="fit">{tr('در محدودهٔ حافظه', 'Within memory')}</option>
                <option>NVIDIA</option>
                <option>AMD</option>
                <option>Intel</option>
              </select>
              <select
                value={order}
                onChange={(e) => sort(e.target.value)}
                aria-label={tr('ترتیب', 'Order')}
              >
                <option value="fit">{tr('تناسب با سیستم', 'Hardware fit')}</option>
                <option value="fps">{tr('بیشترین FPS', 'Highest FPS')}</option>
                <option value="mem">{tr('کمترین VRAM', 'Lowest VRAM')}</option>
                <option value="reports">{tr('تعداد گزارش', 'Most reports')}</option>
              </select>
            </div>
            <div className="benchFilters">
              <label>
                {tr('حداقل FPS', 'Minimum FPS')}
                <select value={minFps} onChange={(e) => setMinFps(Number(e.target.value))}>
                  <option value={-1}>{tr('همه', 'Any')}</option>
                  <option value={0}>{tr('فقط اندازه‌گیری‌شده', 'Measured only')}</option>
                  {[20, 25, 30, 45, 60].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label>
                {tr('حداقل تعداد گزارش', 'Minimum reports')}
                <select value={minReports} onChange={(e) => setMinReports(Number(e.target.value))}>
                  <option value={0}>{tr('همه', 'Any')}</option>
                  {[20, 50, 100, 250, 500].map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <span role="status">{tr(`${all.length} از ${ranked.length} پروژه`, `${all.length} of ${ranked.length} projects`)}</span>
              {all.length > 0 && (minFps >= 0 || minReports || query || filter !== 'all' || stageFilter !== 'all') ? (
                <button className="btn small" onClick={clearFilters}>
                  {tr('پاک کردن فیلترها', 'Clear filters')}
                </button>
              ) : null}
            </div>
            {table(all)}
            <p className="foot">{warning}</p>
          </>
        )}
        {page === 2 && (
          <>
            <div className="line">
              <h2>{tt[2]}</h2>
              <button className="btn small" disabled={!!busy} onClick={rescan}>
                <I n="RefreshCw" cls={busy === 'scan' ? 'spin' : ''} />
                {scan}
              </button>
            </div>
            {strip}
            <div className="pair">
              <div className="panel content">
                <h3>
                  <I n="Gpu" />
                  {tr('انتخاب کارت گرافیک', 'Graphics adapter')}
                </h3>
                {machine.gpus.map((x) => (
                  <button
                    className={'choice ' + (x === gpu ? 'picked' : '')}
                    key={x.name}
                    onClick={() => update({ gpu: x.name })}
                  >
                    <div>
                      <strong dir="ltr">{x.name}</strong>
                      <small dir="ltr">
                        {x.driver} · {x.vram ? gb(x.vram) : 'VRAM —'}
                      </small>
                    </div>
                    {x === gpu && <I n="CircleCheck" />}
                  </button>
                ))}
                <h3>
                  <I n="Monitor" />
                  {tr('سیستم عامل', 'Operating system')}
                </h3>
                <p dir="ltr">{machine.os}</p>
                <p dir="ltr">
                  {machine.cpu} · {machine.threads} threads
                </p>
              </div>
              <div className="panel content">
                <h3>
                  <I n="HardDrive" />
                  {tr('درایو نمایش داده‌شده در خانه', 'Dashboard drive')}
                </h3>
                {machine.disks.map((x) => (
                  <button
                    className={'choice drive ' + (x === drive ? 'picked' : '')}
                    key={x.id}
                    onClick={() => update({ drive: x.id })}
                  >
                    <strong dir="ltr">{x.id}</strong>
                    <div>
                      <small dir="ltr">
                        {gb(x.free)} {tr('خالی از', 'free of')} {gb(x.total)}
                      </small>
                      <span className="bar">
                        <i style={{ width: 100 - (100 * x.free) / x.total + '%' }} />
                      </span>
                    </div>
                    {x === drive && <I n="CircleCheck" />}
                  </button>
                ))}
              </div>
            </div>
            <p className="foot">
              {tr(
                'مقایسه روی همین دستگاه انجام می‌شود. هیچ مشخصات سخت‌افزاری به منبع گزارش‌ها ارسال نمی‌شود.',
                'Hardware matching runs locally. No device specifications are sent to the report source.',
              )}
            </p>
          </>
        )}
        {page === 3 && (
          <>
            <div className="line">
              <h2>{tt[3]}</h2>
            </div>
            <div className="pair">
              <section className="panel content">
                <h3>
                  <I n="Fingerprint" />
                  SHA-256
                </h3>
                <p>
                  {tr(
                    'فایل را انتخاب کن و هش منتشرشده توسط ناشر معتبر را برای مقایسه وارد کن. فایل روی همین دستگاه می‌ماند.',
                    'Choose a file and paste the hash from a trusted publisher. The file stays on this device.',
                  )}
                </p>
                <button
                  className="btn primary"
                  disabled={!!busy}
                  onClick={() =>
                    task('verify', async () => {
                      const f = await request('verify')
                      if (f) {
                        setFile(f)
                        setAv(null)
                        expect('')
                      }
                    })
                  }
                >
                  <I n="FolderOpen" />
                  {busy === 'verify' ? tr('محاسبهٔ هش…', 'Hashing…') : verify}
                </button>
                {file && (
                  <>
                    <p dir="ltr" className="path">
                      {file.path}
                    </p>
                    <code>{file.hash}</code>
                    <input
                      dir="ltr"
                      className="hash"
                      value={expected}
                      placeholder="Expected SHA-256"
                      onChange={(e) => expect(e.target.value)}
                    />
                    <p className={check === 'match' ? 'good' : 'warn'}>{checks[check]}</p>
                  </>
                )}
              </section>
              <section className="panel content">
                <h3>
                  <I n="ShieldCheck" />
                  Microsoft Defender
                </h3>
                <p>
                  {tr(
                    'فایل انتخاب‌شده را با اسکنر نصب‌شدهٔ ویندوز بررسی کن. یکسان بودن هش یا نتیجهٔ اسکن به‌تنهایی تضمین امنیت نیست.',
                    'Scan the selected file with the Windows scanner. Neither a matching hash nor a scan result guarantees safety.',
                  )}
                </p>
                <button
                  className="btn"
                  disabled={!file || !!busy}
                  onClick={() =>
                    task('defender', async () => {
                      setAv(null)
                      setAv(await request('defender'))
                    })
                  }
                >
                  <I n="Shield" />
                  {busy === 'defender' ? tr('در حال اسکن…', 'Scanning…') : tr('شروع اسکن', 'Run scan')}
                </button>
                {av !== null && (
                  <p className={av === 0 ? 'good' : 'warn'}>
                    {av === 0
                      ? tr('اسکن با کد صفر پایان یافت.', 'Scan completed with exit code 0.')
                      : tr(
                          'ممکن است تهدیدی پیدا شده باشد یا اسکن خطا داده باشد. Windows Security را بررسی کن.',
                          'Detection or scan error. Review Windows Security.',
                        )}{' '}
                    ({av})
                  </p>
                )}
              </section>
            </div>
          </>
        )}
        {page === 4 && <GameShelf games={games} busy={busy} tr={tr} action={libraryAction}
          detection={detection} add={chooseGame} icon={n=><I n={n} />} />}
        <footer>
          <span dir="ltr" lang="en">
            {appName}
          </span>
          <Credit />
          <button onClick={() => show('source')}>
            {infoTitle}
            <I n="Info" s={14} />
          </button>
        </footer>
      </div>
      <dialog
        ref={dialog}
        aria-labelledby="modal-heading"
        onCancel={() => show('')}
        onClick={(e) => {
          if (e.target === dialog.current) show('')
        }}
      >
        <div className="inside">
          <div className="line">
            <h2 id="modal-heading">
              {modal === 'game'
                ? tr('نسخهٔ محلی GTA VI', 'Local GTA VI build')
                : modal === 'prefs'
                  ? settings
                  : modal === 'source'
                    ? infoTitle
                    : compare}
            </h2>
            {iconBtn('X', tr('بستن', 'Close'), () => show(''))}
          </div>
          {modal === 'game' && (
            <>
              <p>
                {tr(
                  'فقط فایل اجرایی مورد اعتمادی را انتخاب کن که حق استفاده از آن را داری. بازی و پورت‌ها همراه این برنامه نیستند.',
                  'Select only a trusted executable you are entitled to use. No game files or ports are included.',
                )}
              </p>
              {game && (
                <>
                  <p dir="ltr" className="path">
                    {game.path}
                  </p>
                  <code>{game.hash}</code>
                </>
              )}
              <p>
                {tr(
                  'لانچر مسیر و هش را روی همین دستگاه ذخیره می‌کند و پیش از هر اجرا فایل را با همان هش می‌سنجد.',
                  'The launcher saves the path and SHA-256 locally, then checks the file against it before each launch.',
                )}
              </p>
              {detection}
              <div className="group">
                <button disabled={!!busy} className="btn primary" onClick={chooseGame}>
                  <I n="FolderOpen" />
                  {busy === 'add' ? tr('بررسی…', 'Checking…') : tr('انتخاب فایل EXE', 'Choose EXE')}
                </button>
                {game && (
                  <button
                    className="btn"
                    disabled={!!busy}
                    onClick={() => move(4)}>
                    {tt[4]}
                  </button>
                )}
                <button className="more" onClick={() => move(3)}>
                  {tt[3]}
                  <I n={arrow} />
                </button>
              </div>
            </>
          )}
          {modal === 'prefs' && (
            <>
              <div className="line">
                <span id="language-label">{tr('زبان برنامه', 'Language')}</span>
                <div
                  className="language-options"
                  role="group"
                  aria-labelledby="language-label"
                  dir="ltr"
                >
                  <button lang="en" aria-pressed={!fa} onClick={() => fa && update({ fa: false })}>
                    English
                  </button>
                  <button lang="fa" aria-pressed={fa} onClick={() => !fa && update({ fa: true })}>
                    فارسی
                  </button>
                </div>
              </div>
              <label className="choice">
                <span>
                  {tr(
                    'بررسی PortWatch و GitHub هنگام شروع و هر ۱۵ دقیقه در پنجرهٔ باز',
                    'Check PortWatch and GitHub at startup and every 15 minutes while visible',
                  )}
                </span>
                <input
                  type="checkbox"
                  checked={prefs.auto}
                  onChange={(e) => update({ auto: e.target.checked })}
                />
              </label>
              <section className="updater">
                <div className="line">
                  <strong>{tr('آپدیت لانچر', 'Launcher updates')} · <bdi>v{APP_VERSION}</bdi></strong>
                  <button className="btn small" disabled={updateState === 'checking'} onClick={checkLauncher}>
                    <I n="RefreshCw" s={15} cls={updateState === 'checking' ? 'spin' : ''} />
                    {updateState === 'checking' ? tr('در حال بررسی…', 'Checking…') : tr('بررسی آپدیت', 'Check for updates')}
                  </button>
                </div>
                <label className="choice">
                  {tr('بررسی نسخهٔ جدید در GitHub هنگام شروع', 'Check GitHub for launcher updates at startup')}
                  <input type="checkbox" checked={prefs.updates} disabled={updateState === 'checking'}
                    onChange={(e) => update({ updates: e.target.checked })} />
                </label>
                <div role="status">
                  {updateState === 'current' && tr('نسخهٔ جدیدتری منتشر نشده.', 'No newer stable release is available.')}
                  {updateState === 'failed' && tr('ارتباط با گیت‌هاب یا باز کردن نصاب ممکن نشد. دوباره تلاش کن.', 'Could not reach GitHub or open Setup. Try again.')}
                  {updateState === 'invalid' && tr('نسخه یا فایل تأیید نشد. نصاب اجرا نشد. دوباره بررسی کن.', 'Update verification failed. Setup did not run. Check again.')}
                </div>
                {upgrade && (
                  <>
                    <a href={'https://github.com/Edmond-Jh/VI-Smart-Launcher/releases/tag/' + upgrade.tag} target="_blank" rel="noreferrer">
                      {tr('تغییرات نسخه', 'Release notes')} <bdi>{upgrade.tag}</bdi> ↗
                    </a>
                    <p>{tr(
                      'پس از بررسی SHA-256، لانچر بسته و نصاب بدون امضای دیجیتال باز می‌شود. نصب روی دسکتاپ با تأیید تو انجام می‌شود. فایل پرتابل در پوشه‌های دیگر تغییر نمی‌کند.',
                      'After SHA-256 verification, the launcher exits and unsigned Setup opens. Confirm in Setup to install on the desktop. Portable copies elsewhere stay unchanged.',
                    )}</p>
                    {tracking && <p>{errors.playing}</p>}
                    <button className="btn primary" disabled={!!busy || tracker.fetching || tracking} onClick={installLauncher}>
                      <I n="CloudDownload" />
                      {tr('دانلود و اجرای نصاب', 'Download and open Setup')} <bdi>{(upgrade.size / 1048576).toFixed(1)} MB</bdi>
                    </button>
                  </>
                )}
              </section>
              <button className="choice" onClick={() => move(4)}>
                {tr('مدیریت نسخه‌های GTA VI', 'Manage GTA VI builds')}
                <I n={arrow} />
              </button>
              <button className="choice" onClick={() => show('source')}>
                {infoTitle}
                <I n={arrow} />
              </button>
              <p>
                {tr(
                  'تنظیمات و گزارش‌ها در پایگاه دادهٔ محلی SQLite ذخیره می‌شوند.',
                  'Preferences and cached reports are stored in local SQLite.',
                )}
              </p>
              <a href="notices.txt" target="_blank" rel="noreferrer">
                Open source notices <I n="ArrowUpRight" s={14} />
              </a>
            </>
          )}
          {modal === 'source' && (
            <>
              <div className="about-brand" dir="ltr" lang="en">
                <img src="app.ico" width="48" height="48" alt="" />
                <div>
                  <h3>{appName}</h3>
                  <Credit />
                </div>
              </div>
              <h3>{tr('منابع و روش مقایسه', 'Sources & methodology')}</h3>
              <p>
                <bdi>
                  {sourceName} · {feed.date}
                </bdi>{' '}
                · {feed.rows.length} {tr('پروژه', 'projects')}
              </p>
              <SyncStatus t={tracker} tr={tr} />
              <p>{warning}</p>
              <p>
                {tr(
                  'نسخه‌ها از آخرین انتشار پایدار GitHub هر پروژه به‌نوبت بررسی می‌شوند و ممکن است با نسخهٔ تست‌شده متفاوت باشند. خط تیره یعنی داده‌ای موجود نیست.',
                  'GitHub releases are checked in batches. The latest stable release may differ from the tested version. A dash means no data.',
                )}
              </p>
              <p>
                {tr(
                  'فهرست اولیه شامل ۱۰۸ پروژه از PortWatch است. پروژهٔ پیشنهادی باید لینک منبع، وضعیت تست، آمار برند کارت تو، مصرف حافظه در محدودهٔ سیستم، حداقل ۲۰ گزارش، FPS مشخص و کمتر از یک کرش در ساعت داشته باشد.',
                  'The snapshot includes 108 PortWatch projects. Recommendations require a source link, testing status, your GPU brand in the reports, memory within capacity, at least 20 reports, known FPS and fewer than one crash per hour.',
                )}
              </p>
              <p>
                {tr(
                  'علامت مثبت کنار VRAM نشان می‌دهد مصرف ثبت‌شده چند گیگابایت بیشتر از حافظهٔ کارت تو بوده. مدل دقیق پردازنده، گرافیک و درایور در رتبه‌بندی لحاظ نمی‌شود.',
                  'A plus sign shows how far reported VRAM use exceeded your card’s capacity. The ranking does not account for exact GPU, CPU or driver models.',
                )}
              </p>
              <div className="links">
                <a href="https://portwatch-vi.xyz/api/lab/builds" rel="noreferrer" target="_blank">
                  PortWatch Lab · 17 Dec 2026 ↗
                </a>
                <a href="https://portwatch-vi.xyz/data/community.json" rel="noreferrer" target="_blank">
                  PortWatch · community.json ↗
                </a>
                <a
                  href="https://support.rockstargames.com/articles/4QfG4FmZCf5W1gS8jy4UVT/grand-theft-auto-vi-platform-editions-and-versions"
                  target="_blank"
                  rel="noreferrer"
                >
                  Rockstar Games · Platforms ↗
                </a>
              </div>
              <div className="group">
                <button className="btn small" disabled={!!busy || tracker.fetching} onClick={syncNow}>
                  <I n="RefreshCw" cls={tracker.fetching ? 'spin' : ''} />
                  {sync}
                </button>
                <button
                  className="btn small"
                  disabled={!!busy || tracker.fetching}
                  onClick={() => upload.current?.click()}
                >
                  <I n="Upload" s={16} />
                  {tr('ورود JSON', 'Import JSON')}
                </button>
                {src !== 'snapshot' &&
                  !tracker.fetching &&
                  iconBtn(
                    'RotateCcw',
                    src === 'local' && tracker.saved.live
                      ? tr('بازگشت به آخرین دریافت', 'Restore saved report')
                      : tr('بازگشت به گزارش اولیه', 'Restore snapshot'),
                    () =>
                      task('reset', async () => {
                        await tracker.reset()
                        clearFilters()
                      }),
                  )}
              </div>
            </>
          )}
          {modal === 'compare' && (
            <>
              <div className="compareRow">
                <span></span>
                {selectRow(first, 1)}
                {second && selectRow(second, 2)}
              </div>
              {metrics.map(([k, fn]) => (
                <div className="compareRow" key={k}>
                  <small>{k}</small>
                  <bdi>{fn(first)}</bdi>
                  <bdi>{second ? fn(second) : '—'}</bdi>
                </div>
              ))}
              <div className="advice">
                <I n="Gpu" />
                <bdi>
                  {gpu?.name} · {gb(gpu?.vram)}
                </bdi>
              </div>
              <p>{warning}</p>
              {info}
            </>
          )}
          {toast && modal && (
            <div className="message" role="status">
              {toast}
            </div>
          )}
        </div>
      </dialog>
      <input
        type="file"
        hidden
        ref={upload}
        accept=".json,application/json"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f)
            task('import', async () => {
              if (f.size > 1572864) throw Error('format')
              const report = await tracker.importRaw(await f.text())
              clearFilters()
              tell(tr('گزارش بارگذاری شد', 'Report loaded') + ' · ' + report.date)
            })
        }}
      />
      {toast && !modal && (
        <div className="toast" role="status" onClick={() => notify('')}>
          {toast}
        </div>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
