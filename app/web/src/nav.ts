/**
 * Navigation model, kept free of DOM globals so it can be unit tested with a fake History.
 *
 * Every history entry carries `{ i, l, g }`:
 *  - i: in-app depth. 1 is the first screen of this app session; a pushed screen is i + 1.
 *  - l: number of open layers (sheets, modals, video player, lightbox) on that entry. A layer is a
 *       history entry with the same URL, so the Android back gesture pops it and closes the layer.
 *  - g: the guard entry under the first screen. Back from the first screen lands on it, and we then
 *       walk up the logical parents (or ask "back again to exit" on Today) instead of leaving the app.
 */
export interface HistoryLike {
  state: any
  pushState(state: any, title: string, url?: string): void
  replaceState(state: any, title: string, url?: string): void
  back(): void
  go(delta: number): void
}
export interface NavEnv {
  raw(): string
  now(): number
  toast(message: string): void
  notify(): void
  /** Chapter of a question, when it is known. */
  topicOf?(questionId: string): string | undefined
}

export const HOME = 'today'
export const TABS = ['today', 'syllabus', 'test', 'you'] as const
export type TabId = (typeof TABS)[number]

const split = (raw: string) => raw.split('?')[0].split('/').filter(Boolean)
/** A chapter id has a dot ("ga.quant"), a subject id never does ("ga"). So no topic list is needed to tell them apart. */
const isChapter = (id: string) => id.includes('.')
const subjectOf = (chapter: string) => chapter.split('.')[0]
/** Under `learn/` these are screens of their own; anything else there is a subject or a chapter. */
const LEARN_PAGES = ['readiness', 'course', 'sheet'], LEARN_LISTS = ['notes', 'bookmarks']

/** Where a route lives now. Old routes (bookmarks, plan tasks, reminders) map to their new home; everything else comes back unchanged. */
export function resolveRoute(raw: string): string {
  const [a, b, c] = split(raw), at = raw.indexOf('?'), query = at < 0 ? '' : raw.slice(at)
  switch (a) {
    case 'learn':
      if (!b) return 'syllabus'
      if (LEARN_LISTS.includes(b)) return raw
      if (LEARN_PAGES.includes(b)) return c ? raw : 'syllabus'
      return c ? raw : 'syllabus/' + b + query
    case 'practice':
      if (!b) return 'syllabus'
      // "Past papers: Algorithms" asks for a subject's questions, not for its chapter list
      return 'syllabus/' + b + (isChapter(b) || query ? '/questions' + query : '')
    case 'browse': return new URLSearchParams(query).get('by') === 'year' ? raw : 'syllabus'
    case 'cards': return b === 'deck' && c && isChapter(c) ? `syllabus/${c}/cards` : raw
    case 'plan': return b === 'calendar' ? 'calendar' : raw
    default: return raw
  }
}

/** The tab a route belongs to. */
export function tabOf(raw: string): TabId {
  const [a, b] = split(raw)
  switch (a) {
    case undefined: case 'today': case 'plan': case 'calendar': return 'today'
    case 'learn': return LEARN_LISTS.includes(b) ? 'you' : 'syllabus' // My notes and Saved questions are opened from You
    case 'syllabus': case 'practice': case 'search': return 'syllabus'
    case 'test': case 'browse': case 'drill': return 'test'
    default: return 'you'
  }
}
/** Screens that take the whole window: no tabs, no rail. They are never what a tab goes back to. */
export function isFullScreen(raw: string): boolean {
  const [a, b, c] = split(raw)
  return a === 'q' || a === 'mistakes' || (a === 'test' && (b === 'run' || b === 'result')) || (a === 'cards' && (b === 'review' || b === 'game'))
    || (a === 'learn' && !!c && b !== 'course' && b !== 'sheet')
}
export const isHome = (raw: string) => { const p = split(raw); return !p.length || (p.length === 1 && p[0] === HOME) }

/** The screen one level up; null for Today. `topicOf` gives the chapter of a question, when it is known. */
export function parentRoute(route: string, topicOf?: (questionId: string) => string | undefined): string | null {
  const raw = resolveRoute(route), [a, b, c] = split(raw)
  if (isHome(raw)) return null
  switch (a) {
    case 'syllabus': return c ? `syllabus/${b}` : !b ? HOME : isChapter(b) ? 'syllabus/' + subjectOf(b) : 'syllabus'
    case 'learn': return LEARN_LISTS.includes(b) ? 'you' : 'syllabus/' + (LEARN_PAGES.includes(b) ? c : b)
    case 'search': return 'syllabus'
    case 'q': {
      const from = new URLSearchParams(raw.split('?')[1] ?? '').get('from')
      if (from && !/^(q)?\//.test(from)) return resolveRoute(from)
      const topic = topicOf?.(b); return topic ? `syllabus/${topic}/questions` : 'syllabus'
    }
    case 'browse': case 'drill': return 'test'
    case 'test': case 'plan': case 'calendar': return b ? a : HOME
    case 'cards': return b ? 'cards' : 'you'
    case 'dev': return 'settings'
    case 'stats': case 'log': case 'settings': case 'insights': case 'mistakes': case 'priority': return 'you'
    default: return HOME
  }
}

export class Nav {
  layers: { id: number; close: () => void }[] = []
  private seq = 0
  private pending = 0
  private starting = false
  private deferred: (() => void)[] = []
  private unguarded = false
  private exitAt = -1e12
  forceReplace = false
  constructor(private h: HistoryLike, private env: NavEnv) {}

  get depth(): number { return this.h.state?.i ?? 1 }

  /**
   * Call once at startup. A fresh load (no state) is depth 1 and still needs a guard entry below it. A reload comes back on the entry of the sheet
   * that was open, and nothing is open now: step down to the entry of the screen, or the first Back would do nothing. True while that is under way.
   */
  init(): boolean {
    if (this.h.state?.i == null) { this.h.replaceState({ i: 1, l: 0 }, '', '#/' + this.env.raw()); this.unguarded = true }
    const l = this.h.state?.l ?? 0
    if (!l) return false
    this.pending++; this.starting = true; this.h.go(-l); return true
  }
  /** The browser did not answer the step down (its history was cut): go on from here. */
  giveUp() { if (this.starting) { this.h.replaceState({ ...this.h.state, l: 0 }, ''); this.onPop() } }
  /** Needs a user gesture in Chrome, otherwise "back" skips the entry. Safe to call repeatedly. */
  armGuard() {
    if (!this.unguarded || this.h.state?.i !== 1 || (this.h.state?.l ?? 0) !== 0) return
    this.unguarded = false
    const url = '#/' + this.env.raw()
    this.h.replaceState({ i: 0, g: 1, l: 0 }, '', url)
    this.h.pushState({ i: 1, l: 0 }, '', url)
  }

  private settled(fn: () => void) { if (this.pending > 0) this.deferred.push(fn); else fn() }

  /** Close every open layer (without calling their handlers' side effects twice), then run `then` when history has settled. */
  private unwindLayers(then: () => void) {
    if (!this.layers.length) return then()
    const ls = this.layers.splice(0), k = Math.min(ls.length, this.h.state?.l ?? 0)
    if (k > 0) { this.pending++; this.deferred.push(then) } // set first: close handlers that call back() must be ignored
    for (const l of ls) l.close()
    if (k > 0) this.h.go(-k); else then()
  }

  /** Every move goes through here, so an old route can never become an entry. */
  go(path: string, replace = false) {
    const raw = resolveRoute(path.replace(/^[#/]+/, ''))
    this.settled(() => this.unwindLayers(() => {
      this.armGuard()
      const url = '#/' + raw
      const d = this.depth
      if (replace || this.forceReplace) this.h.replaceState({ i: d, l: 0 }, '', url)
      else if (this.env.raw() !== raw) this.h.pushState({ i: d + 1, l: 0 }, '', url)
      this.env.notify()
    }))
  }

  /** Header arrow / app "close" buttons: history back when the app has history, else go to the logical parent (replacing). */
  back(fallback?: string | (() => void) | null) {
    if (this.pending > 0) return
    if (this.layers.length || this.depth > 1) { this.h.back(); return }
    this.forceReplace = true
    try {
      if (typeof fallback === 'function') fallback()
      else this.go(fallback || parentRoute(this.env.raw(), this.env.topicOf) || HOME, true)
    } finally { this.forceReplace = false }
  }

  /** Leave the current screen for good: close open layers, then back (or the fallback when the app has no history). */
  exit(fallback?: string | (() => void) | null) { this.settled(() => this.unwindLayers(() => this.back(fallback))) }

  /** Register an open layer. Returns an id for removeLayer. */
  pushLayer(close: () => void): number {
    const id = ++this.seq
    this.settled(() => {
      this.armGuard()
      this.layers.push({ id, close })
      this.h.pushState({ i: this.depth, l: this.layers.length }, '', '#/' + this.env.raw())
    })
    return id
  }
  /** The UI closed the layer (button, scrim, Escape): drop its history entry. */
  removeLayer(id: number) {
    const k = this.layers.findIndex((l) => l.id === id)
    if (k < 0) return
    const wasTop = k === this.layers.length - 1 && (this.h.state?.l ?? 0) === this.layers.length
    this.layers.splice(k, 1)
    if (wasTop) { this.pending++; this.h.back() }
  }

  /** popstate (hardware back, gesture, history.back, forward). */
  onPop() {
    this.starting = false
    if (this.pending > 0) this.pending--
    const s = this.h.state ?? { i: 1, l: 0 }
    const l = s.l ?? 0
    while (this.layers.length > l) { const top = this.layers.pop()!; top.close() }
    if (s.g) this.guardHit()
    else this.env.notify()
    if (this.pending === 0 && this.deferred.length) { const run = this.deferred.splice(0); run.forEach((f) => f()) }
  }

  private guardHit() {
    const raw = this.env.raw()
    const parent = isHome(raw) ? null : parentRoute(raw, this.env.topicOf)
    const to = '#/' + (parent ?? raw)
    if (parent === null) {
      if (this.env.now() - this.exitAt < 2000) { this.exitAt = -1e12; this.h.back(); return }
      this.exitAt = this.env.now()
      this.env.toast('Press back again to exit')
    }
    this.h.replaceState({ i: 0, g: 1, l: 0 }, '', to)
    this.h.pushState({ i: 1, l: 0 }, '', to)
    this.env.notify()
  }
}
