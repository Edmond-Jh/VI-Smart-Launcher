import React from 'react'
import type { Stage, Change } from './model'
import type { useTracker } from './tracker'
type Translate = (fa: string, en: string) => string
type Props = { t: ReturnType<typeof useTracker>; tr: Translate }
type Filter = Stage | 'all' | 'new'
export function stageLabel(key: Stage, tr: Translate) {
  return {
    testing: tr('در حال تست', 'Testing'),
    nominated: tr('نامزد تست', 'Nominated'),
    held: tr('در انتظار', 'On hold'),
    retired: tr('متوقف‌شده', 'Retired'),
    unknown: tr('نامشخص', 'Unknown'),
  }[key]
}
function stamp(v: string | number) {
  const d = new Date(v)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    d.getFullYear() +
    '-' +
    pad(d.getMonth() + 1) +
    '-' +
    pad(d.getDate()) +
    ' · ' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}
export function SyncStatus({ t, tr }: Props) {
  const { src, error, online, saved, fetching, feed, stale, checked } = t
  const reason: Record<string, string> = {
    dns: tr('آدرس PortWatch پیدا نشد (DNS).', 'Cannot resolve PortWatch (DNS).'),
    tls: tr('اتصال امن برقرار نشد.', 'Secure connection failed.'),
    timeout: tr('زمان دریافت گزارش تمام شد.', 'The source timed out.'),
    limited: tr('محدودیت موقت درخواست‌ها.', 'Request limit reached.'),
    stale: tr('گزارش قدیمی‌تر بود و کنار گذاشته شد.', 'Older report ignored.'),
    format: tr('گزارش نامعتبر بود.', 'Invalid report ignored.'),
    partial: tr('گزارش ناقص بود.', 'Incomplete report ignored.'),
    cache: tr('خواندن گزارش ذخیره‌شده ممکن نشد.', 'Could not read the cache.'),
    save: tr('ذخیرهٔ گزارش جدید ممکن نشد.', 'New report could not be saved.'),
  }
  const label = fetching
    ? tr('در حال بررسی…', 'Checking…')
    : error
      ? tr('به‌روزرسانی ناموفق', 'Update failed')
      : src === 'local'
        ? tr('فایل شخصی', 'Local file')
        : src === 'snapshot'
          ? tr('گزارش اولیه', 'Snapshot')
          : online
            ? tr('دریافت شد', 'Synced')
            : tr('گزارش ذخیره‌شده', 'Cached')
  return (
    <section className="syncStatus" role="status">
      <div className="syncTimes">
        <strong data-state={fetching ? 'pending' : error || stale ? 'warning' : online ? 'ok' : 'saved'}>
          <i />
          {label}
        </strong>
        <span>
          {tr('زمان گزارش', 'Report')} <bdi dir="ltr">{stamp(feed.updated)}</bdi>
        </span>
        <span>
          {tr('آخرین دریافت موفق', 'Last sync')}{' '}
          <bdi dir="ltr">{saved.syncedAt ? stamp(saved.syncedAt) : '—'}</bdi>
        </span>
        {checked && !fetching && error ? (
          <span>
            {tr('آخرین تلاش', 'Last attempt')} <bdi dir="ltr">{stamp(checked).slice(-5)}</bdi>
          </span>
        ) : null}
      </div>
      {!fetching && error && (
        <div className="syncWarning">
          {reason[error] || tr('ارتباط با منبع قطع است.', 'Source unavailable.')}{' '}
          {tr('اطلاعات قبلی حفظ شد.', 'Previous data kept.')}
        </div>
      )}
      {stale && (
        <div className="syncWarning">
          {tr('بیش از ۲۴ ساعت از انتشار گزارش می‌گذرد.', 'This report is over 24 hours old.')}
        </div>
      )}
      {src === 'local' && (
        <div>
          {tr(
            'به‌روزرسانی خودکار متوقف است. برای برگشت به دادهٔ آنلاین دکمهٔ به‌روزرسانی را بزن.',
            'Auto refresh is paused for this file. Refresh manually to switch back to online data.',
          )}
        </div>
      )}
      {src === 'portwatch' && saved.partial && (
        <div className="syncWarning">
          {tr(
            'فهرست پروژه‌ها ناقص بود. وضعیت‌های قبلی تا دریافت بعدی حفظ شده‌اند.',
            'Catalog incomplete. Previous project statuses retained where needed.',
          )}
        </div>
      )}
      {src === 'portwatch' && saved.releaseIssue && (
        <div className="syncWarning">
          {tr('بررسی بعضی نسخه‌های GitHub ممکن نشد.', 'Some GitHub releases could not be checked.')}
        </div>
      )}
    </section>
  )
}
function Delta({ c, tr }: { c: Change; tr: Translate }) {
  const labels = {
    new: tr('پروژهٔ جدید', 'New project'),
    unlisted: tr('خروج از فهرست', 'Unlisted'),
    status: tr('تغییر وضعیت', 'Status'),
    metrics: tr('آمار', 'Results'),
    release: tr('نسخهٔ GitHub', 'GitHub release'),
  }
  const names = [
    'FPS',
    'VRAM (GB)',
    'RAM (GB)',
    tr('کرش در ساعت', 'Crashes / h'),
    tr('گزارش‌ها', 'Reports'),
    'RT',
  ]
  const before = c.before.split(' / '),
    after = c.after.split(' / ')
  const label = (s: string) => stageLabel(s as Stage, tr) || s
  return (
    <div className="delta">
      <bdi title={c.id}>{c.id === 'cnf' ? 'LarpCity · CNF' : c.name}</bdi>
      <span>{labels[c.kind]}</span>
      <div>
        {c.kind === 'metrics' ? (
          names.map((n, i) =>
            before[i] === after[i] ? null : (
              <span key={n}>
                {n}{' '}
                <bdi dir="ltr">
                  {before[i]} → {after[i]}
                </bdi>
              </span>
            ),
          )
        ) : c.kind === 'new' || c.kind === 'unlisted' ? (
          label(c.after || c.before)
        ) : c.kind === 'release' ? (
          <bdi dir="ltr">
            {c.before} → {c.after}
          </bdi>
        ) : (
          <span>
            {label(c.before)} {tr('←', '→')} {label(c.after)}
          </span>
        )}
      </div>
    </div>
  )
}
export function TrackerPanel({
  t,
  tr,
  auto,
  setAuto,
  stage,
  setStage,
  fresh,
}: Props & {
  auto: boolean
  setAuto: (b: boolean) => void
  stage: Filter
  setStage: (s: Filter) => void
  fresh: Set<string>
}) {
  const tabs: Filter[] = ['all', 'testing', 'nominated', 'held', 'retired', 'unknown', 'new']
  return (
    <>
      <div className="panel tracker">
        <div className="trackerTitle">
          <h3 dir="ltr">
            PortWatch <span> / </span> Live Tracker
          </h3>
          <label>
            <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
            {tr('بررسی خودکار هر ۱۵ دقیقه', 'Auto refresh every 15 min')}
          </label>
        </div>
        <SyncStatus t={t} tr={tr} />
        {t.changes.length > 0 && (
          <details className="history">
            <summary>
              {tr('آخرین تغییرات', 'Latest changes')} ({t.changes.length})
              {t.previous && (
                <small>
                  {' '}
                  · {tr('نسبت به', 'Since')} <bdi dir="ltr">{stamp(t.previous.updated)}</bdi>
                </small>
              )}
            </summary>
            <div>
              {t.changes.map((c) => (
                <Delta key={c.id + ':' + c.kind} c={c} tr={tr} />
              ))}
            </div>
          </details>
        )}
      </div>
      <div className="stageBar" role="group" aria-label={tr('وضعیت پروژه‌ها', 'Project status')}>
        {tabs.map((s) => {
          const count =
            s === 'all'
              ? t.feed.rows.length
              : s === 'new'
                ? fresh.size
                : t.feed.rows.filter((r) => r.status === s).length
          if (!count && s !== stage) return null
          return (
            <button key={s} onClick={() => setStage(s)} aria-pressed={s === stage}>
              {s === 'all' ? tr('همه', 'All') : s === 'new' ? tr('جدید', 'New') : stageLabel(s, tr)}{' '}
              <bdi>{count}</bdi>
            </button>
          )
        })}
      </div>
    </>
  )
}
