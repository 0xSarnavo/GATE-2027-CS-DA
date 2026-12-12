import { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { cx } from './util'
import { back, backTarget, go, openTab, parent, route, useLayer } from './router'
import { TABS, isFullScreen, tabOf, type TabId } from './nav'
import { setSync, useSync, syncState } from './store'
import { flush, getSettings, getTopics, peek } from './api'
import { moduleEnabled, tabs, useModules } from './modules'
import { dayDiff, fmtDate, today } from './util'
import { LoadError, Skeleton } from './kit'

// ---------- data loading ----------
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = [], peekFn?: () => Promise<T | undefined>) {
  const [data, setData] = useState<T | undefined>(undefined)
  const [error, setError] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const seq = useRef(0)
  const run = () => {
    const n = ++seq.current
    setError('')
    peekFn?.().then((c) => { if (c !== undefined && n === seq.current) { setData((d) => d ?? c); setLoading(false) } })
    fn().then((r) => { if (n === seq.current) { setData(r); setLoading(false) } })
      .catch((e) => { if (n === seq.current) { setError(e?.message || 'Failed to load'); setLoading(false) } })
  }
  useEffect(run, deps)
  return { data, error, loading: loading && data === undefined, reload: run, set: setData }
}

// ---------- toast ----------
let toastFn: (m: string, action?: { label: string; run: () => void }, ms?: number) => void = () => {}
export const toast = (m: string, action?: { label: string; run: () => void }, ms?: number) => toastFn(m, action, ms)
export function Toasts() {
  const [item, setItem] = useState<{ message: string; action?: { label: string; run: () => void } } | null>(null)
  const t = useRef<ReturnType<typeof setTimeout>>()
  useEffect(() => { toastFn = (message, action, ms = 5000) => { setItem({ message, action }); clearTimeout(t.current); t.current = setTimeout(() => setItem(null), ms) }; return () => clearTimeout(t.current) }, [])
  return item ? <div class="toast row between" role="status"><span>{item.message}</span>{item.action && <button class="toast-undo" onClick={() => { item.action!.run(); setItem(null) }}>{item.action.label}</button>}</div> : null
}

// ---------- icons ----------
const I = (d: string, extra = '') => ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d + extra }} />
)
export const Icon = {
  today: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'),
  syllabus: I('<rect x="3.5" y="3.5" width="4.5" height="4.5" rx="1" fill="currentColor"/><rect x="9.75" y="3.5" width="4.5" height="4.5" rx="1" fill="currentColor"/><rect x="16" y="3.5" width="4.5" height="4.5" rx="1"/><rect x="3.5" y="9.75" width="4.5" height="4.5" rx="1" fill="currentColor"/><rect x="9.75" y="9.75" width="4.5" height="4.5" rx="1"/><rect x="3.5" y="16" width="4.5" height="4.5" rx="1"/>'),
  test: I('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 3h5M12 3v3"/>'),
  plan: I('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  more: I('<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>'),
  back: I('<path d="M15 5l-7 7 7 7"/>'),
  search: I('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  flag: I('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  chev: I('<path d="M9 6l6 6-6 6"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  lock: I('<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  star: I('<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>'),
  starFill: ({ size = 22 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>,
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  calc: I('<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>'),
  grid: I('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
  cal: I('<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>'),
}


// ---------- celebration: CSS-only confetti, ~1s, hidden under reduced motion (CSS) ----------
export function Confetti({ fire }: { fire: boolean }) {
  const [on, setOn] = useState(false)
  useEffect(() => { if (!fire) return; if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; setOn(true); const t = setTimeout(() => setOn(false), 1300); return () => clearTimeout(t) }, [fire])
  if (!on) return null
  const colors = ['#ff7a00', '#ffc800', '#ffffff', '#1f9d55', '#cc5f00', '#0a0a0a']
  return (
    <div class="confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => <i style={{ '--l': (i * 2.8 + (i % 3) * 1.5) % 100 + '%', '--r': (i * 47) % 360 + 'deg', '--dx': ((i % 7) - 3) * 18 + 'px', '--d': (i % 9) * 40 + 'ms', '--c': colors[i % colors.length] } as any} />)}
    </div>
  )
}

// ---------- layout ----------
/** True while the media query matches. */
export function useMedia(query: string) {
  const [on, set] = useState(() => matchMedia(query).matches)
  useEffect(() => { const m = matchMedia(query), f = () => set(m.matches); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [query])
  return on
}

/** Only there when something is wrong or slow: a save that goes through at once says nothing. */
export function SyncPill() {
  const s = useSync()
  const busy = s.syncing || s.queued > 0
  const [slow, setSlow] = useState(false)
  useEffect(() => { if (!busy) { setSlow(false); return } const t = setTimeout(() => setSlow(true), 1000); return () => clearTimeout(t) }, [busy])
  if (!s.offline && !s.failed && !s.error && !(busy && slow)) return null
  const label = s.error ? 'Offline storage unavailable' : s.failed ? `${s.failed} change${s.failed === 1 ? '' : 's'} not saved` : s.offline ? (s.queued ? `Offline, ${s.queued} queued` : 'Offline') : s.syncing ? 'Syncing...' : `${s.queued} queued`
  return (
    <button class={cx('sync', s.offline && 'off')} aria-haspopup={s.failed ? 'dialog' : undefined} onClick={() => { if (s.failed) setSync({ asking: true }); else if (!s.offline) void flush().catch(e => toast(String(e))) }} title={s.error || label}>
      <span class="sync-dot" />{label}
    </button>
  )
}

const NAMES: Record<string, string> = {
  today: 'Today', syllabus: 'Syllabus', test: 'Test', you: 'You', plan: 'Plan', calendar: 'Calendar', cards: 'Cards', mistakes: 'Mistakes', log: 'Log', stats: 'Progress',
  settings: 'Settings', insights: 'Doubts', 'insights/reports': 'Reports', priority: 'Where the marks are', drill: '60-second drill', browse: 'Past papers', search: 'Search',
  'learn/notes': 'My notes', 'learn/bookmarks': 'Saved questions',
}
let topicNames: Map<string, string> | undefined
/** The name of a screen, for the bar of the one above it. Chapters and subjects come from the topic list, read once. */
export function useScreenName(raw: string): string | undefined {
  const path = raw.split('?')[0], [a, id] = path.split('/')
  const topic = a === 'syllabus' ? id : undefined
  const [, loaded] = useState(0)
  useEffect(() => {
    if (!topic || topicNames) return
    let live = true
    getTopics().then((ts) => { topicNames = new Map(ts.map((t) => [t.id, t.name])); if (live) loaded(1) }).catch(() => {})
    return () => { live = false }
  }, [topic])
  return topic ? topicNames?.get(topic) : NAMES[path] ?? NAMES[a]
}

interface HeaderProps {
  title?: ComponentChildren
  /** A fact about the page. Never a line that says the title again. */
  sub?: ComponentChildren
  /** Where Back goes when the app has no history; by default the parent of the route. */
  onBack?: boolean | (() => void)
  /** At most one action. */
  right?: ComponentChildren
  /** The parent's name. Left out, it is looked up. */
  crumb?: string
  /** Full screen: what the bar holds in the middle (a `Segs`). The title is then only read out; leave it off when the page has its own h1. */
  mid?: ComponentChildren
  /** Ignored, the profile menu is gone. */
  menu?: boolean
}
/**
 * Three looks, chosen by the route:
 *  - a tab root has its h1 in the page and no bar;
 *  - a full-screen page has a bar with Close, the middle, one action;
 *  - any other page has a bar with one target, Back and the name of the screen it lands on, and its h1 below, where it can wrap.
 */
export function Header({ title, sub, onBack, right, crumb, mid }: HeaderProps) {
  const { raw } = route()
  const to = backTarget(), name = useScreenName(to)
  const up = () => back(typeof onBack === 'function' ? onBack : undefined)
  if (isFullScreen(raw)) return (
    <header class="hdr hdr-full">
      <button class="icon-btn" aria-label="Close" onClick={up}><Icon.close /></button>
      {mid ? <>{title && <h1 class="sr">{title}</h1>}<div class="hdr-mid">{mid}</div></> : <div class="hdr-t"><h1>{title}</h1>{sub && <span class="k-meta">{sub}</span>}</div>}
      <SyncPill />
      {right}
    </header>
  )
  if (!onBack && !crumb && (TABS as readonly string[]).includes(raw.split(/[/?]/)[0] || 'today')) return (
    <header class="hdr-home">
      <div class="hdr-t"><h1>{title}</h1>{sub && <p class="k-meta">{sub}</p>}</div>
      {right}
      <SyncPill />
    </header>
  )
  // `crumb` names the parent; after coming from somewhere else the bar names that screen, because that is where the tap goes
  const label = (to === parent() && crumb) || name || crumb || 'Back'
  return (<>
    <header class="hdr">
      <button class="hdr-up" aria-label={label === 'Back' ? label : `Back to ${label}`} onClick={up}><span class="icon-btn"><Icon.back /></span><span class="k-crumb">{label}</span></button>
      <SyncPill />
      {right}
    </header>
    <div class="hdr-h"><h1>{typeof title === 'string' ? title.replace(/\//g, '/\u200b') : title /* a long name may break after a slash, not inside a word */}</h1>{sub && <p class="k-meta">{sub}</p>}</div>
  </>)
}

/** Below 1000px the bar at the bottom, from 1000px the rail at the left. */
export function TabBar({ hidden }: { hidden?: boolean }) {
  useModules()
  const wide = useMedia('(min-width: 1000px)')
  const active = tabOf(route().raw)
  return (
    <nav class="tabs" aria-label="Main" hidden={hidden}>
      {wide && <span class="rail-name" aria-hidden="true">GATE <b>27</b></span>}
      {tabs.filter((t) => moduleEnabled(t.module)).map(({ id, label }) => {
        const Ic = TAB_ICONS[id]
        return <a href={`#/${id}`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); openTab(id) }} class={cx('tab', active === id && 'on')} aria-current={active === id ? 'page' : undefined}><Ic /><span>{label}</span></a>
      })}
      {wide && !hidden && <RailExtras />}
    </nav>
  )
}
const TAB_ICONS: Record<TabId, (p: { size?: number }) => any> = { today: Icon.today, syllabus: Icon.syllabus, test: Icon.test, you: Icon.user }

/** Search ("/" jumps to it) and the days left. */
function RailExtras() {
  const box = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState('')
  const exam = useLoad(getSettings, [], () => peek('/settings').then((r: any) => r?.settings ?? r)).data?.exam_date as string | undefined
  const days = exam ? dayDiff(today(), exam) : -1
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[aria-modal=true]')) return
      if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return
      e.preventDefault(); box.current?.focus()
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  return (<>
    <form class="rail-find" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) { go('search?q=' + encodeURIComponent(q.trim())); setQ(''); box.current?.blur() } }}>
      <Icon.search size={20} />
      <input ref={box} type="search" aria-label="Search" aria-keyshortcuts="/" placeholder="Search" value={q} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); e.currentTarget.blur() } }} />
      <kbd aria-hidden="true">/</kbd>
    </form>
    {days >= 0 && <p class="rail-days k-meta">{days > 0 ? <><b class="k-n">{days}</b>{days === 1 ? 'day' : 'days'} to the exam</> : 'Exam day'}<br />{fmtDate(exam!, { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
  </>)
}

export function Sheet({ title, onClose, children }: { title?: string; onClose: () => void; children: ComponentChildren }) {
  const el = useRef<HTMLDivElement>(null)
  useLayer(true, onClose) // system back closes the sheet first
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    if (!el.current?.contains(document.activeElement)) el.current?.focus() // inputs with autoFocus keep it
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose()
      if (e.key !== 'Tab' || !el.current) return // keep Tab inside the dialog
      const f = [...el.current.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,textarea,a[href]')]
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === el.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    addEventListener('keydown', k); return () => { removeEventListener('keydown', k); prev?.focus?.() }
  }, [])
  return (
    <>
      <div class="scrim" onClick={onClose} />
      <div class="sheet" ref={el} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}>
        <div class="grab" />
        {title && <h2>{title}</h2>}
        {children}
      </div>
    </>
  )
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div class="seg" role="group">
      {options.map(([v, l]) => <button aria-pressed={value === v} class={cx(value === v && 'on')} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export const Loading = ({ error, retry = () => location.reload() }: { error?: string; retry?: () => void }) =>
  error ? <LoadError error={error} retry={retry} /> : <Skeleton rows={4} />
export function Field({ label, children, hint }: { label: string; children: ComponentChildren; hint?: string }) {
  return <label class="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>
}
export function Stepper({ value, onChange, step = 1, min = 0, max = 999, suffix = '' }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  return (
    <div class="stepper">
      <button type="button" aria-label="Decrease" onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>-</button>
      <output>{value}{suffix}</output>
      <button type="button" aria-label="Increase" onClick={() => onChange(Math.min(max, +(value + step).toFixed(2)))}>+</button>
    </div>
  )
}
/** 1 to 5; tapping the chosen one again clears it. */
export function Scale({ value, onChange, label }: { value: number | null; onChange: (n: number | null) => void; label: string }) {
  return (
    <div class="field" role="group" aria-label={`${label}, 1 is low and 5 is high`}><span>{label}</span>
      <div class="scale">{[1, 2, 3, 4, 5].map((n) => <button type="button" aria-pressed={value === n} class={cx(value === n && 'on')} onClick={() => onChange(value === n ? null : n)}>{n}</button>)}</div>
    </div>
  )
}
export { syncState }

/** Brand mark. Drop the real logo into web/public/logo.svg; until then it is the placeholder "27" tile. */
export function Logo({ size = 76 }: { size?: number }) {
  const [bad, setBad] = useState(false)
  return bad
    ? <div class="logo" style={{ width: size + 'px', height: size + 'px' }} aria-hidden="true">27</div>
    : <span class="logo-pair" style={{ width: size + 'px', height: size + 'px' }} aria-hidden="true">
        <img class="logo-img logo-on-light" src="/logo.svg" width={size} height={size} alt="" onError={() => setBad(true)} />
        <img class="logo-img logo-on-dark" src="/logo-dark.svg" width={size} height={size} alt="" />
      </span>
}

/** Plain text for copying/searching: drops Markdown/LaTeX markup but keeps the words and numbers. */
export function plainText(s = ''): string {
  return s.replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*/g, '')).replace(/\$\$?([^$]+)\$\$?/g, '$1')
    .replace(/\\(text|mathrm|mathbf|operatorname)\{([^}]*)\}/g, '$2').replace(/\\[a-zA-Z]+/g, ' ').replace(/[{}]/g, '')
    .replace(/[*_`#>]/g, '').replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim()
}
