import { useEffect, useRef, useState } from 'react'
import {
  Build,
  Feed,
  initial,
  initialPrevious,
  parseCatalog,
  parseFeed,
  combine,
  differences,
  restoreFeed,
  releaseMeta,
} from './model'

export type Request = (route: string, body?: string) => Promise<any>
export type SavedReports = {
  live?: Feed
  previous?: Feed
  local?: Feed
  syncedAt?: number
  partial?: boolean
  releaseIssue?: boolean
}
export function readReports(raw: string): SavedReports {
  if (!raw) return {}
  const saved = JSON.parse(raw)
  if (saved.raw) {
    const report = parseFeed(JSON.parse(saved.raw))
    if (saved.source === 'portwatch')
      return Date.parse(report.updated) >= Date.parse(initial.updated) ? { live: report } : {}
    return { local: report }
  }
  const reports: SavedReports = {}
  if (saved.live) {
    const live = restoreFeed(saved.live)
    if (Date.parse(live.updated) >= Date.parse(initial.updated)) {
      reports.live = live
      if (saved.previous) reports.previous = restoreFeed(saved.previous)
      if (Number.isFinite(saved.syncedAt)) reports.syncedAt = saved.syncedAt
      reports.partial = !!saved.partial
      reports.releaseIssue = !!saved.releaseIssue
    }
  }
  if (saved.local) reports.local = restoreFeed(saved.local)
  return reports
}

async function versions(rows: Build[], request: Request, now: number) {
  // Rotate through the oldest checks. Never follow URLs or execute content from a feed.
  const due = rows
    .filter(
      (b) =>
        b.repo && !b.carried && b.status === 'testing' && (!b.checked || now - b.checked >= 3600000),
    )
    .sort((a, b) => (a.checked || 0) - (b.checked || 0) || b.reports - a.reports)
  const repos = [...new Set(due.map((r) => r.repo!))].slice(0, 8)
  let failed = false
  for (let i = 0; i < repos.length; i += 4) {
    await Promise.all(
      repos.slice(i, i + 4).map(async (repo) => {
        try {
          const details = releaseMeta(JSON.parse(await request('release', repo)))
          if (!details) throw Error('format')
          for (const row of due.filter((r) => r.repo === repo)) {
            if (!row.published || Date.parse(details.published) >= Date.parse(row.published))
              Object.assign(row, details)
          }
        } catch (e: any) {
          if (e.message !== 'unlisted') failed = true
        } finally {
          for (const row of due.filter((r) => r.repo === repo)) row.checked = now
        }
      }),
    )
    if (failed) break
  }
  return failed
}
export async function collect(request: Request, saved: SavedReports): Promise<SavedReports> {
  const base = saved.live || initial
  const [raw, lab] = await Promise.all([
    request('feed'),
    request('catalog')
      .then((s) => parseCatalog(JSON.parse(s)))
      .catch(() => null),
  ])
  let report: Feed
  try {
    report = parseFeed(JSON.parse(raw))
  } catch {
    throw Error('format')
  }
  const before = base.rows.filter((r) => r.reports > 0).length
  if (
    report.rows.length < before * 0.9 ||
    report.rows.filter((r) => r.reports > 0).length < before * 0.9
  )
    throw Error('partial')
  const complete =
    lab && lab.size >= Math.max(report.rows.length * 0.9, base.rows.length * 0.9) ? lab : null
  const live = combine(report, complete, base)
  const releaseIssue = await versions(live.rows, request, Date.now())
  const previous = differences(base, live).length
    ? base
    : saved.previous || (!saved.live ? initialPrevious : undefined)
  return { live, previous, syncedAt: Date.now(), partial: !complete, releaseIssue }
}

export function useTracker(request: Request, ready: boolean, auto: boolean) {
  const [saved, setSaved] = useState<SavedReports>({})
  const [error, setError] = useState('')
  const [fetching, setFetching] = useState(false)
  const [checked, setChecked] = useState(0)
  const [online, setOnline] = useState(false)
  const [now, setNow] = useState(Date.now)
  const state = useRef<SavedReports>({})
  const running = useRef(false)
  function apply(value: SavedReports) {
    state.current = value
    setSaved(value)
  }
  function load(raw: string) {
    try {
      apply(readReports(raw))
    } catch {
      setError('cache')
    }
  }
  async function commit(value: SavedReports) {
    try {
      await request('cache', JSON.stringify(value))
    } catch {
      throw Error('save')
    }
    apply(value)
  }
  async function refresh(automatic = false) {
    if (running.current || (automatic && state.current.local)) return
    running.current = true
    setFetching(true)
    try {
      const data = await collect(request, state.current)
      await commit(data)
      setOnline(true)
      setError('')
    } catch (e: any) {
      setError(e.message || 'offline')
      setOnline(false)
    } finally {
      running.current = false
      const t = Date.now()
      setNow(t)
      setChecked(t)
      setFetching(false)
    }
  }
  async function importRaw(raw: string) {
    if (running.current) throw Error('busy')
    let local: Feed
    try {
      local = parseFeed(JSON.parse(raw.replace(/^\uFEFF/, '')))
    } catch {
      throw Error('format')
    }
    running.current = true
    try {
      await commit({ ...state.current, local })
      setError('')
      setOnline(false)
      return local
    } finally {
      running.current = false
    }
  }
  async function reset() {
    if (running.current) throw Error('busy')
    running.current = true
    try {
      await commit(state.current.local ? { ...state.current, local: undefined } : {})
      setError('')
      setOnline(false)
      setChecked(0)
    } finally {
      running.current = false
    }
  }
  useEffect(() => {
    if (!ready || !auto) return
    let last = 0
    function tick() {
      if (document.hidden || Date.now() - last < 15 * 60000 || running.current || state.current.local)
        return
      last = Date.now()
      refresh(true)
    }
    tick()
    const timer = window.setInterval(tick, 60000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [ready, auto])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  const feed = saved.local || saved.live || initial
  const src = saved.local ? 'local' : saved.live ? 'portwatch' : 'snapshot'
  const previous = src === 'snapshot' ? initialPrevious : saved.previous
  const changes = previous && !saved.local ? differences(previous, feed) : []
  const stale = now - Date.parse(feed.updated) > 24 * 3600000
  return {
    saved,
    previous,
    src,
    feed,
    error,
    fetching,
    checked,
    online,
    changes,
    stale,
    load,
    refresh,
    importRaw,
    reset,
  }
}
