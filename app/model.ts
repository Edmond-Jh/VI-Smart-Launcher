import snapshot from './snapshot.json'
import baseline from './baseline.json'
export type GPU = { name: string; vram: number | null; driver: string }
export type Machine = {
  cpu: string
  threads: number
  ram: number
  os: string
  gpus: GPU[]
  disks: { id: string; free: number; total: number }[]
}
export type Stage = 'testing' | 'nominated' | 'held' | 'retired' | 'unknown'
export type Build = {
  id: string
  name: string
  vendor: string
  samples?: Record<string, { reports: number; fps: number | null }>
  fps: number | null
  vram: number | null
  ram: number | null
  minRam?: boolean
  minVram?: boolean
  reports: number
  crash: number | null
  status: Stage
  rt: string
  repo?: string
  version?: string
  published?: string
  checked?: number
  carried?: boolean
}
export type Feed = { date: string; updated: string; rows: Build[] }
export const initial: Feed = {
  ...snapshot,
  date: snapshot.updated.slice(0, 10),
  rows: snapshot.rows as Build[],
}
// The preceding report is stored as a reverse delta to avoid duplicating unchanged rows.
const baselineMetrics: Record<string, Partial<Build>> = baseline.metrics
export const initialPrevious: Feed = {
  updated: baseline.updated,
  date: baseline.updated.slice(0, 10),
  rows: initial.rows.map((row) => ({ ...row, ...baselineMetrics[row.id] })),
}
const valid = (v: unknown, hi = 1000, zero = false): number | null =>
  typeof v === 'number' && Number.isFinite(v) && (zero ? v >= 0 : v > 0) && v <= hi ? v : null
function time(s: unknown) {
  if (
    typeof s !== 'string' ||
    !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d))?$/.test(s)
  )
    return null
  const t = Date.parse(s)
  if (
    !Number.isFinite(t) ||
    t < Date.UTC(2026, 0, 1) ||
    t > Date.now() + 5 * 60000 ||
    new Date(Date.parse(s.slice(0, 10))).toISOString().slice(0, 10) !== s.slice(0, 10)
  )
    return null
  return new Date(t).toISOString()
}
function stage(s: unknown): Stage {
  switch (String(s).toLowerCase()) {
    case 'testing':
    case 'active':
      return 'testing'
    case 'retired':
    case 'archived':
    case 'blocked':
    case 'removed':
    case 'unavailable':
      return 'retired'
    case 'held':
    case 'paused':
    case 'on-hold':
      return 'held'
    case 'nominated':
    case 'candidate':
      return 'nominated'
    default:
      return 'unknown'
  }
}
function repoName(s: any): string | undefined {
  return typeof s === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_][a-zA-Z0-9._-]{0,99}$/.test(s)
    ? s
    : undefined
}
export function releaseMeta(v: any) {
  if (
    !v ||
    v.draft !== false ||
    v.prerelease !== false ||
    typeof v.tag_name !== 'string' ||
    !/^[a-zA-Z0-9][a-zA-Z0-9+_.-]{0,59}$/.test(v.tag_name)
  )
    return
  const published = time(v.published_at)
  if (published) return { version: v.tag_name, published }
}
function base(id: unknown, b: any): Build | null {
  const name = typeof b?.name === 'string' ? b.name.trim() : ''
  if (
    typeof id !== 'string' ||
    !/^[a-z0-9_][a-z0-9_.-]{0,99}$/i.test(id) ||
    !name ||
    name.length > 96 ||
    /[\x00-\x1f<>\u202a-\u202e\u2066-\u2069]/.test(name)
  )
    return null
  return {
    id,
    name,
    vendor: 'Mixed',
    status: stage(b.status),
    repo: repoName(b.repo),
    fps: null,
    ram: null,
    vram: null,
    reports: 0,
    crash: null,
    rt: 'unknown',
  }
}
function samples(data: any) {
  const result: NonNullable<Build['samples']> = {}
  for (const name of ['NVIDIA', 'Intel', 'AMD']) {
    const count = valid(data?.[name]?.reports, 10000000)
    if (count && Number.isInteger(count)) result[name] = { reports: count, fps: valid(data[name].fps) }
  }
  return Object.keys(result).length ? result : undefined
}
export function parseFeed(data: any): Feed {
  const updated = time(data?.updated)
  if (!updated || !data?.builds || typeof data.builds !== 'object' || Array.isArray(data.builds))
    throw Error('format')
  const rows: Build[] = []
  const entries = Object.entries<any>(data.builds)
  if (entries.length > 500) throw Error('format')
  for (const [id, b] of entries) {
    const row = base(id, b)
    if (!row) continue
    const off = b.modes?.off?.gta
    const stat = off ? b.modes.off : b
    const reports = valid(stat.reports, 10000000, true)
    if (reports === null || !Number.isInteger(reports) || (!stat.gta && reports > 0)) continue
    const v = stat.byVendor || b.byVendor
    const vendors = ['NVIDIA', 'AMD', 'Intel'].filter((k) => valid(v?.[k]?.reports, 10000000))
    const limits = stat.memoryAtLeast || b.memoryAtLeast
    rows.push({
      ...row,
      vendor: vendors.join(', ') || 'Mixed',
      samples: samples(stat.byVendor),
      reports,
      fps: valid(stat.gta?.fps),
      vram: valid(stat.gta?.vramGb, 512),
      ram: valid(stat.gta?.ramGb, 2048),
      minRam: limits?.ram === true,
      minVram: limits?.vram === true,
      rt: off ? 'off' : b.rt === 'on' ? 'on' : b.rt === 'off' ? 'off' : 'unknown',
      crash: valid(stat.crashesPerHour, 1000, true),
    })
  }
  if (!rows.length || rows.length < entries.length * 0.9) throw Error('format')
  return { date: updated.slice(0, 10), updated, rows }
}
export function parseCatalog(raw: any) {
  if (!Array.isArray(raw?.builds) || raw.builds.length > 500) throw Error('format')
  const items = new Map<string, Build>()
  for (const b of raw.builds) {
    const item = base(b?.id, b)
    if (item && item.status !== 'unknown') items.set(item.id, item)
  }
  if (!items.size || items.size < raw.builds.length * 0.9) throw Error('format')
  return items
}
export function combine(report: Feed, lab: Map<string, Build> | null, previous: Feed): Feed {
  if (Date.parse(report.updated) < Date.parse(previous.updated)) throw Error('stale')
  const old = new Map(previous.rows.map((r) => [r.id, r]))
  const rows = new Map(report.rows.map((r) => [r.id, { ...r }]))
  if (lab) {
    for (const [id, entry] of lab) {
      const metric = rows.get(id)
      if (!metric) rows.set(id, { ...entry })
      else {
        metric.status = entry.status
        metric.repo = entry.repo || metric.repo
      }
    }
  } else {
    for (const r of previous.rows) if (!rows.has(r.id)) rows.set(r.id, { ...r, carried: true })
  }
  for (const r of rows.values()) {
    const last = old.get(r.id)
    if (!lab && last) {
      if (r.status === 'unknown') r.status = last.status
      if (!r.repo) r.repo = last.repo
    }
    if (last && r.repo && last.repo?.toLowerCase() === r.repo.toLowerCase()) {
      r.version = last.version
      r.published = last.published
      r.checked = last.checked
    }
  }
  return { ...report, rows: [...rows.values()] }
}
export function restoreFeed(saved: any): Feed {
  if (!Array.isArray(saved?.rows) || !saved.rows.length || saved.rows.length > 1000)
    throw Error('format')
  const updated = time(saved.updated)
  if (!updated) throw Error('format')
  const rows: Build[] = saved.rows.map((r: any) => {
    const row = base(r.id, r)
    if (
      !row ||
      typeof r.vendor !== 'string' ||
      r.vendor.length > 40 ||
      valid(r.reports, 10000000, true) === null
    )
      throw Error('format')
    const version = releaseMeta({
      tag_name: r.version,
      published_at: r.published,
      draft: false,
      prerelease: false,
    })
    return {
      ...row,
      ...version,
      checked: valid(r.checked, Date.now() + 300000) || undefined,
      vendor: r.vendor,
      samples: samples(r.samples),
      reports: r.reports,
      rt: r.rt === 'on' ? 'on' : r.rt === 'off' ? 'off' : 'unknown',
      minRam: r.minRam === true,
      minVram: r.minVram === true,
      carried: r.carried === true,
      fps: valid(r.fps),
      ram: valid(r.ram, 2048),
      vram: valid(r.vram, 512),
      crash: valid(r.crash, 1000, true),
    }
  })
  if (new Set(rows.map((r) => r.id)).size !== rows.length) throw Error('format')
  return { date: updated.slice(0, 10), updated, rows }
}
export type Change = {
  id: string
  name: string
  kind: 'new' | 'unlisted' | 'status' | 'release' | 'metrics'
  before: string
  after: string
}
export function differences(before: Feed, after: Feed): Change[] {
  const old = new Map(before.rows.map((r) => [r.id, r]))
  const changes: Change[] = []
  const stats = (b: Build) =>
    [
      b.fps,
      b.minVram && b.vram ? '≥' + b.vram : b.vram,
      b.minRam && b.ram ? '≥' + b.ram : b.ram,
      b.crash,
      b.reports,
      b.rt,
    ]
      .map((v) => v ?? '—')
      .join(' / ')
  for (const r of after.rows) {
    const prev = old.get(r.id)
    old.delete(r.id)
    if (r.carried) continue
    function add(kind: Change['kind'], from: string, to: string) {
      changes.push({ id: r.id, name: r.name, kind, before: from, after: to })
    }
    if (!prev) {
      add('new', '', r.status)
      continue
    }
    if (prev.status !== r.status) add('status', prev.status, r.status)
    if (r.version && prev.version !== r.version) add('release', prev.version || '—', r.version)
    if (stats(prev) !== stats(r)) add('metrics', stats(prev), stats(r))
  }
  for (const r of old.values())
    changes.push({ id: r.id, name: r.name, kind: 'unlisted', before: r.status, after: '' })
  return changes.sort((a, b) => Number(a.kind === 'metrics') - Number(b.kind === 'metrics'))
}
export const vendorOf = (name?: string) =>
  /nvidia|geforce/i.test(name || '')
    ? 'NVIDIA'
    : /AMD|Radeon/i.test(name || '')
      ? 'AMD'
      : /Intel/i.test(name || '')
        ? 'Intel'
        : ''
export function assess(b: Build, g?: GPU, ram?: number) {
  const vendor = vendorOf(g?.name)
  if (b.status === 'retired') return 'archived'
  if (b.status !== 'testing' || b.carried || !b.reports || (!b.fps && !b.vram)) return 'unknown'
  if (vendor && b.vendor !== 'Mixed' && !b.vendor.includes(vendor)) return 'vendor'
  if (g?.vram && b.vram && b.vram > g.vram) return 'vram'
  if (ram && b.ram && b.ram > ram) return 'ram'
  if (b.minRam || b.minVram || !g?.vram || !b.vram || !b.ram || !ram || !vendor || b.vendor === 'Mixed')
    return 'unknown'
  return 'within'
}
export function rank(rows: Build[], g?: GPU, ram?: number) {
  const level = { within: 0, unknown: 3, vram: 1, ram: 2, vendor: 4, archived: 5 }
  return [...rows].sort((a, b) => {
    const x = assess(a, g, ram),
      y = assess(b, g, ram)
    const priority = (r: Build) =>
      r.carried
        ? 5
        : r.status === 'testing'
          ? r.fps != null
            ? 0
            : 1
          : r.status === 'nominated'
            ? 2
            : r.status === 'retired'
              ? 4
              : 3
    return (
      priority(a) - priority(b) ||
      level[x] - level[y] ||
      (x === 'vram' ? (a.vram || 0) - (b.vram || 0) : 0) ||
      (b.fps || 0) - (a.fps || 0) ||
      b.reports - a.reports
    )
  })
}
export function shortlist(rows: Build[], g?: GPU, ram?: number) {
  const vendor = vendorOf(g?.name)
  const vram = g?.vram
  if (!vendor || !vram || !ram) return []
  const eligible = rows.flatMap(b => {
    if (b.id === 'vodka-rdna' && vendor !== 'AMD') return []
    const sample = b.samples?.[vendor]
    if (!b.vendor.split(/,\s*/).includes(vendor) || b.status !== 'testing' || b.carried ||
        !b.fps || !b.ram || !b.vram || b.minRam || b.minVram || b.crash == null ||
        b.crash >= 1 || b.reports < 20 || (b.samples && !sample)) return []
    const vGap = Math.max(0, b.vram - vram)
    const rGap = Math.max(0, b.ram - ram)
    const gap = vGap / vram + rGap / ram
    const fps = sample?.fps ?? b.fps
    const reports = sample?.fps ? sample.reports : b.reports
    return [{ b, fps, reports, vendor: sample?.fps ? vendor : '', vGap, rGap, gap, crash:b.crash }]
  })
  const sorted = eligible.sort((a,b) => a.gap-b.gap || b.fps-a.fps || a.crash-b.crash ||
    b.reports-a.reports || a.b.id.localeCompare(b.b.id))
  const matches = sorted.filter(r => !r.gap)
  return (matches.length ? matches : sorted).slice(0,3)
}
export function candidate(rows: Build[], g?: GPU, ram?: number) {
  return shortlist(rows,g,ram).find(row => !row.gap)?.b
}
export const prettyName = (b: Build) => (b.id === 'cnf' ? 'LarpCity · CNF' : b.name)
export function checksumResult(actual: string, expected: string) {
  const clean = expected.trim().toLowerCase()
  if (!clean) return 'blank'
  if (!/^[0-9a-f]{64}$/.test(clean)) return 'invalid'
  return clean === actual.toLowerCase() ? 'match' : 'mismatch'
}
