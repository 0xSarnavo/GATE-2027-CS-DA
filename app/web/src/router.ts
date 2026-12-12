import { useEffect, useRef, useState } from 'preact/hooks'
import { Nav, parentRoute, resolveRoute, isFullScreen, tabOf, HOME, type TabId } from './nav'

export interface Route { parts: string[]; query: URLSearchParams; raw: string }
const parse = (): Route => {
  const h = location.hash.replace(/^#\/?/, '')
  const [p, q = ''] = h.split('?')
  return { parts: p.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(q), raw: h }
}

/** An address from outside (bookmark, reminder, an entry from before an update) is swapped for its new home before any screen reads it. */
const settle = () => { const raw = parse().raw, to = resolveRoute(raw); if (to !== raw) history.replaceState(history.state, '', '#/' + to) }
if (typeof location !== 'undefined') settle()

const positions = new Map<string, number>()
const lastInTab = new Map<TabId, string>()
const remember = (raw: string) => { if (!isFullScreen(raw)) lastInTab.set(tabOf(raw), raw) }
/** The route at each depth of this session, so a header can name the screen its Back button lands on. */
const trail: string[] = []
const TRAIL = 'gate.trail' // kept for this tab, because an update reloads the page and the browser keeps its history
const keepTrail = (raw: string) => { trail.length = nav.depth; trail[nav.depth] = raw; try { sessionStorage.setItem(TRAIL, JSON.stringify(trail)) } catch { /* private mode: the name of the parent has to do */ } }
const subs = new Set<() => void>()
let last = typeof location !== 'undefined' ? parse().raw : ''
let toastFn: (m: string) => void = () => {}
export const setNavToast = (f: (m: string) => void) => { toastFn = f }
/** Chapter of a question, told by the question screen once it has loaded. Used when a question has no `from`. */
const topics = new Map<string, string>()
const topicOf = (id: string) => topics.get(id)
export const setQuestionTopic = (id: string, topic: string) => { topics.set(id, topic) }

/** Scroll back to where a screen was left. Its list may still be loading, so keep trying for a moment, until the user scrolls. */
let restoring = 0
const stop = () => { cancelAnimationFrame(restoring) }
function restore(y: number) {
  stop()
  const until = performance.now() + 1500
  const step = () => { window.scrollTo(0, y); if (Math.abs(scrollY - y) > 1 && performance.now() < until) restoring = requestAnimationFrame(step) }
  restoring = requestAnimationFrame(step)
}

const nav = new Nav(
  typeof history !== 'undefined' ? history : ({} as any),
  {
    raw: () => parse().raw,
    topicOf,
    now: () => Date.now(),
    toast: (m) => toastFn(m),
    notify: () => {
      const next = parse().raw
      if (next !== last) {
        positions.set(last, scrollY); last = next
        remember(next)
        restore(positions.get(next) ?? 0)
      }
      keepTrail(next)
      subs.forEach((f) => f())
    },
  },
)
if (typeof window !== 'undefined') {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  if (nav.init()) setTimeout(() => nav.giveUp(), 1000)
  try { const t = JSON.parse(sessionStorage.getItem(TRAIL) ?? '[]'); if (t[nav.depth] === last) trail.push(...t) } catch { /* as above */ }
  remember(last); keepTrail(last)
  addEventListener('popstate', () => { settle(); nav.onPop() })
  addEventListener('hashchange', () => { settle(); subs.forEach((f) => f()) })
  for (const ev of ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const) addEventListener(ev, stop, { passive: true, capture: true })
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown'] as const) addEventListener(ev, () => nav.armGuard(), { once: true, capture: true })
}

export function useRoute(): Route {
  const [r, setR] = useState(parse())
  useEffect(() => {
    const f = () => { const n = parse(); setR((o) => (o.raw === n.raw ? o : n)) }
    subs.add(f); f(); return () => { subs.delete(f) }
  }, [])
  return r
}
/** The current route, read once. Use `useRoute` to follow it. */
export const route = parse
export const go = (path: string, replace = false) => {
  path = path.replace(/^[#/]+/, '')
  if (/^q\//.test(path) && !/[?&]from=/.test(path)) {
    const current = parse().raw
    const origin = current.startsWith('q/') ? new URLSearchParams(current.split('?')[1] ?? '').get('from') : current
    if (origin && !origin.startsWith('q/')) path += (path.includes('?') ? '&' : '?') + 'from=' + encodeURIComponent(origin)
  }
  nav.go(path, replace)
}
/** Tab bar and rail: replaces the entry, so back does not cycle through tabs. A tab opens where it was left; the active tab goes to
 *  its root, and to the top when it is already there. Today always opens Today. */
export function openTab(id: TabId) {
  const { raw } = parse(), active = tabOf(raw) === id
  if (active) positions.delete(id)
  if (raw === id) return restore(0)
  nav.go(active || id === HOME ? id : lastInTab.get(id) ?? id, true)
}
/** The logical parent of the current screen. */
export const parent = () => parentRoute(parse().raw, topicOf) ?? HOME
/** Where Back lands: the previous screen when the app has history, else the parent. */
export const backTarget = () => (nav.depth > 1 ? trail[nav.depth - 1] : undefined) ?? parent()
/** Native-style back: history back when the app has history, else the fallback / logical parent. */
export const back = (fallback?: string | (() => void) | null) => nav.back(fallback ?? parent())
export const exit = (fallback?: string | (() => void) | null) => nav.exit(fallback ?? parent())
export const hasHistory = () => nav.depth > 1
/** Tie an open sheet/modal/player to a history entry: system back closes it first. A new `again` puts one that Back took away while it stays open under a new entry. */
export function useLayer(open: boolean, close: () => void, again?: unknown) {
  const ref = useRef(close); ref.current = close
  useEffect(() => {
    if (!open) return
    const id = nav.pushLayer(() => ref.current())
    return () => nav.removeLayer(id)
  }, [open, again])
}
