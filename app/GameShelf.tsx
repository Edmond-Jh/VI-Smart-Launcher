import React, { useState } from 'react'

export type Game = {
  id: string
  name: string
  notes: string
  path: string
  hash: string
  favorite: boolean
  confirmLaunch: boolean
  cover: string | null
  pid: number
  last: number
  elapsed: number
}
type Props = {
  games: Game[]
  tr: (fa: string, en: string) => string
  busy: string
  add: () => void
  action: (key: string, value: string, done?: (data: any) => void) => void
  icon: (name: 'Gamepad2'|'Play'|'FolderPlus'|'Search'|'FolderOpen'|'Settings2'|'Star'|'Clock3') => React.ReactNode
}
export function GameShelf({games, tr, busy, add, action, icon}: Props) {
  const [favorites, filter] = useState(false)
  const [query, search] = useState('')
  const [editing, edit] = useState<Game | null>(null)
  const [confirm, ask] = useState(false)
  const current = games.find(g => g.id === editing?.id)
  const rows = games.filter(g => (!favorites || g.favorite) &&
    (g.name+' '+g.path).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => Number(b.favorite)-Number(a.favorite) || b.last-a.last || a.name.localeCompare(b.name))
  const time = (g:Game) => {
    const mins = Math.floor(g.elapsed / 60000)
    if (!mins && g.elapsed) return tr('کمتر از یک دقیقه','< 1 min')
    return tr(`${Math.floor(mins/60)} ساعت و ${mins%60} دقیقه`, `${Math.floor(mins/60)}h ${mins%60}m`)
  }
  const cover = (g:Game) => (
    <div className="gameArt">
      {g.cover ? <img src={'cover/'+g.id+'?v='+g.cover} alt="" /> : <span>{'VI'}</span>}
      {g.pid > 0 && <strong>{tr('در حال اجرا','Playing')}</strong>}
    </div>
  )
  if (editing && current) return (
    <section className="gameEditor">
      <div>
        <button className="more" onClick={()=>edit(null)}>{tr('بازگشت به نسخه‌ها','Back to builds')}</button>
        {cover(current)}
        <div className="group">
          <button className="btn small" disabled={!!busy} onClick={()=>action('cover',current.id)}>{tr('انتخاب کاور','Choose cover')}</button>
          {current.cover && <button className="more" disabled={!!busy} onClick={()=>action('clear-cover',current.id)}>{tr('حذف کاور','Clear cover')}</button>}
        </div>
        <p className="foot">JPG / PNG · 12 MB · 600 × 360</p>
      </div>
      <div className="panel content">
        <h2>{tr('پروفایل نسخه','Build profile')}</h2>
        <label>{tr('نام نسخه','Build name')}<input maxLength={100} value={editing.name} onChange={e=>edit({...editing,name:e.target.value})}/></label>
        <label>{tr('یادداشت و تنظیمات بازی','Game settings and notes')}<textarea maxLength={1000} rows={3} value={editing.notes} onChange={e=>edit({...editing,notes:e.target.value})}/></label>
        <p className="foot">{tr('یادداشت‌ها فقط برای خودت ذخیره می‌شوند و تنظیمات بازی را تغییر نمی‌دهند.','Private notes only. Game files and settings stay unchanged.')}</p>
        <label className="choice">
          {tr('پیش از اجرای این نسخه تأیید بگیر','Ask before launching this build')}
          <input type="checkbox" checked={editing.confirmLaunch} onChange={e=>edit({...editing,confirmLaunch:e.target.checked})}/>
        </label>
        <p dir="ltr">{current.path}</p>
        <details><summary>SHA-256</summary><code dir="ltr">{current.hash}</code></details>
        <div className="group">
          <button className="btn primary" disabled={!!busy||!editing.name.trim()} onClick={()=>action('profile',JSON.stringify({id:current.id,name:editing.name,notes:editing.notes,confirmLaunch:editing.confirmLaunch}),()=>edit(null))}>{tr('ذخیره','Save profile')}</button>
          <button className="btn" disabled={!!busy} onClick={()=>action('folder',current.id)}>{icon('FolderOpen')}{tr('پوشهٔ بازی','Open folder')}</button>
          <button className="more" disabled={!!busy||!!current.pid} onClick={()=>ask(true)}>{tr('حذف پروفایل','Remove profile')}</button>
        </div>
        {confirm && <div className="advice group">
          {tr('پروفایل و زمان بازی پاک می‌شود. فایل بازی باقی می‌ماند.','Remove the profile and playtime? The game files stay on disk.')}
          <button className="btn small" disabled={!!busy} onClick={()=>action('remove',current.id,()=>edit(null))}>{tr('تأیید حذف','Confirm removal')}</button>
          <button className="more" onClick={()=>ask(false)}>{tr('لغو','Cancel')}</button>
        </div>}
      </div>
    </section>
  )
  return (
    <section className="shelf">
      <div className="line">
        <h2>{tr('نسخه‌های GTA VI','GTA VI builds')} · {games.length}</h2>
        <div className="group">
          <button className="btn primary" disabled={!!busy} onClick={add}>{icon('FolderPlus')}{tr('افزودن نسخه','Add build')}</button>
        </div>
      </div>
      <p className="foot">{tr('برای هر نسخه، فایل اجرایی GTA VI را خودت انتخاب کن. لانچر پوشه‌های بازی‌ها را جست‌وجو نمی‌کند.', 'Select the GTA VI executable for each build. The launcher does not scan game folders.')}</p>
      {games.length>0 && <div className="filters">
        <label>{icon('Search')}<input type="search" value={query} onChange={e=>search(e.target.value)} placeholder={tr('جست‌وجوی نام یا مسیر نسخه','Search by build name or path')}/></label>
        <button className={'btn '+(favorites?'primary':'')} aria-pressed={favorites} onClick={()=>filter(!favorites)}>{icon('Star')}{tr('علاقه‌مندی‌ها','Favorites')}</button>
      </div>}
      {!rows.length && <div className="panel emptyGames">
        {icon('Gamepad2')}<h2>{games.length?tr('نسخه‌ای پیدا نشد','No matching builds'):tr('اولین نسخه را اضافه کن','Add your first build')}</h2>
        <p>{games.length?tr('عبارت جست‌وجو یا فیلتر را تغییر بده.','Change your search or favorites filter.'):tr('بعد از افزودن نسخه می‌تونی برای اون اسم بذاری و به صفحهٔ اصلی پینش کنی.','Name your build and pin it to Overview for quick launch.')}</p>
      </div>}
      <div className="gameGrid">
        {rows.map(g=><article key={g.id} className="panel gameCard">
          {cover(g)}
          <div className="gameInfo">
            <div className="line">
              <h3 title={g.path}><bdi>{g.name}</bdi></h3>
              <button className={'icon '+(g.favorite?'saved':'')} aria-label={tr('علاقه‌مندی ','Favorite ')+g.name} aria-pressed={g.favorite} disabled={!!busy} onClick={()=>action('favorite',g.id)}>{icon('Star')}</button>
            </div>
            <div className="buildPath" dir="ltr" title={g.path}>{g.path}</div>
            <div className="gameTime">{icon('Clock3')} {time(g)} · {g.last?new Date(g.last).toLocaleDateString(tr('fa-IR','en-GB')):tr('هنوز اجرا نشده','Never played')}</div>
            <div className="group">
              <button className="btn primary" disabled={!!busy||!!g.pid} onClick={()=>action('launch',g.id)}>{icon('Play')}{tr('اجرا','Play')}</button>
              <button className="icon" aria-label={tr('پروفایل ','Profile ')+g.name} onClick={()=>{ask(false);edit(g)}}>{icon('Settings2')}</button>
              {g.id===games[0].id?<small>{tr('صفحهٔ اصلی','On overview')}</small>:<button className="more" disabled={!!busy} onClick={()=>action('select-game',g.id)}>{tr('پین به خانه','Pin to overview')}</button>}
            </div>
          </div>
        </article>)}
      </div>
      <p className="foot">{tr('زمان بازی پس از پایان فایل اجرایی انتخاب‌شده ثبت می‌شود. پیش از هر اجرا فایل بررسی می‌شود.','Playtime is recorded when the selected process exits. Each launch checks the saved file fingerprint.')}</p>
    </section>
  )
}
