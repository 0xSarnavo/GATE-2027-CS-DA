import { describe, expect, test } from 'bun:test'
import { isFullScreen, Nav, parentRoute, resolveRoute, tabOf, type HistoryLike } from './nav'

/** Synchronous stand-in for window.history that fires onPop like the browser does after back()/go(). */
function setup(start = 'today', fresh = true, topicOf?: (id: string) => string | undefined, kept?: { state: any; url: string }[]) {
  const entries = kept ?? [{ state: fresh ? null : { i: 1, l: 0 }, url: start }] as { state: any; url: string }[]
  let idx = entries.length - 1
  const toasts: string[] = []
  let exited = false, notifies = 0
  let nav: Nav
  const h: HistoryLike = {
    get state() { return entries[idx].state },
    pushState(s, _t, u) { entries.splice(idx + 1); entries.push({ state: s, url: (u ?? '#/' + entries[idx].url).replace(/^#\//, '') }); idx++ },
    replaceState(s, _t, u) { entries[idx] = { state: s, url: u != null ? u.replace(/^#\//, '') : entries[idx].url } },
    back() { h.go(-1) },
    go(d) { const n = idx + d; if (n < 0) { exited = true; return } idx = n; nav.onPop() },
  }
  let t = 1000
  nav = new Nav(h, { raw: () => entries[idx].url, now: () => t, toast: (m) => toasts.push(m), notify: () => { notifies++ }, topicOf })
  nav.init()
  return { nav, h, entries, toasts, route: () => entries[idx].url, depth: () => idx, tick: (ms: number) => { t += ms }, exited: () => exited, notifies: () => notifies }
}

describe('resolveRoute: every row of the route table', () => {
  const moved: [string, string][] = [
    ['learn', 'syllabus'], ['learn/', 'syllabus'],
    ['learn/ga', 'syllabus/ga'], ['learn/found', 'syllabus/found'],
    ['learn/ga.quant', 'syllabus/ga.quant'],
    ['learn/sheet', 'syllabus'],
    ['practice', 'syllabus'],
    ['practice/ga', 'syllabus/ga'],
    ['practice/algo?mode=free&source=pyq', 'syllabus/algo/questions?mode=free&source=pyq'],
    ['practice/ga.quant', 'syllabus/ga.quant/questions'],
    ['practice/ga.quant?mode=free', 'syllabus/ga.quant/questions?mode=free'],
    ['practice/ga.quant?source=pyq', 'syllabus/ga.quant/questions?source=pyq'],
    ['practice/ga.quant?atom=q1', 'syllabus/ga.quant/questions?atom=q1'],
    ['browse', 'syllabus'], ['browse?by=subject', 'syllabus'],
    ['cards/deck/ga.quant', 'syllabus/ga.quant/cards'],
    ['plan/calendar', 'calendar'],
  ]
  const same = [
    '', 'today', 'today?sheet=checkin', 'today?sheet=time', 'today?plan=1',
    'syllabus', 'syllabus?paper=DA', 'syllabus/ga', 'syllabus/ga.quant', 'syllabus/algo/questions?mode=free', 'you',
    ...['questions', 'cards', 'videos', 'notes', 'mistakes'].map((x) => 'syllabus/ga.quant/' + x),
    'learn/ga.quant/q1', 'learn/readiness/ga.quant', 'learn/course/ga', 'learn/sheet/ga', 'learn/notes', 'learn/bookmarks',
    'browse?by=year', 'q/gen.ga.quant.001', 'q/gen.ga.quant.001?from=syllabus%2Fga.quant', 'q/done', 'mistakes', 'priority', 'drill',
    'test', 'test?setup=quick&paper=CS', 'test/run/x', 'test/result/x',
    'cards', 'cards/review', 'cards/review?limit=10', 'cards/game/match', 'cards/add', 'cards/add?topic=ga.quant', 'cards/deck/none',
    'plan', 'plan/2026-12-12', 'calendar', 'calendar?m=2026-12', 'calendar/day/2026-12-12',
    'log', 'log/mocks', 'stats', 'insights', 'insights/reports', 'settings', 'search', 'search?q=tree', 'dev', 'dev/anim',
  ]
  for (const [from, to] of moved) test(`${from} -> ${to}`, () => { expect(resolveRoute(from)).toBe(to); expect(resolveRoute(to)).toBe(to) })
  for (const r of same) test(`${r || '(empty)'} stays`, () => expect(resolveRoute(r)).toBe(r))
})

describe('tabOf', () => {
  const rows: Record<string, string[]> = {
    today: ['', 'today', 'today?plan=1', 'plan', 'plan/2026-12-12', 'calendar', 'calendar/day/2026-12-12'],
    syllabus: ['syllabus', 'syllabus/ga', 'syllabus/ga.quant/questions', 'learn/ga.quant/q1', 'learn/course/ga', 'search?q=tree'],
    test: ['test', 'test/result/x', 'browse?by=year', 'drill'],
    you: ['you', 'cards', 'cards/add', 'log', 'stats', 'settings', 'insights/reports', 'priority', 'learn/notes', 'learn/bookmarks', 'dev'],
  }
  for (const [tab, routes] of Object.entries(rows)) test(tab, () => { for (const r of routes) expect(tabOf(r)).toBe(tab as any) })
  test('full-screen routes, which a tab never goes back to', () => {
    for (const r of ['q/x?from=today', 'q/done', 'mistakes', 'cards/review?limit=10', 'cards/game/match', 'test/run/x', 'test/result/x', 'learn/ga.quant/q1', 'learn/readiness/ga.quant']) expect(isFullScreen(r)).toBe(true)
    for (const r of ['today', 'syllabus/ga.quant/questions', 'cards', 'cards/add', 'test', 'learn/notes', 'learn/course/ga', 'learn/sheet/ga', 'search']) expect(isFullScreen(r)).toBe(false)
  })
})

describe('parentRoute', () => {
  const rows: [string, string | null][] = [
    ['today', null], ['', null], ['today?plan=1', null],
    ['syllabus', 'today'], ['test', 'today'], ['you', 'today'], ['test?setup=quick', 'today'],
    ...['questions', 'cards', 'videos', 'notes', 'mistakes'].map((x): [string, string] => ['syllabus/ga.quant/' + x, 'syllabus/ga.quant']),
    ['syllabus/algo/questions?mode=free', 'syllabus/algo'],
    ['syllabus/ga.quant', 'syllabus/ga'], ['syllabus/ga', 'syllabus'], ['syllabus/found', 'syllabus'],
    ['learn/ga.quant/q1', 'syllabus/ga.quant'],
    ['learn/readiness/ga.quant', 'syllabus/ga.quant'], ['learn/course/ga', 'syllabus/ga'], ['learn/sheet/ga', 'syllabus/ga'],
    ...['learn/notes', 'learn/bookmarks', 'stats', 'log', 'log/mocks', 'settings', 'insights', 'insights/reports', 'cards', 'mistakes', 'priority'].map((x): [string, string] => [x, 'you']),
    ['cards/review', 'cards'], ['cards/add', 'cards'], ['cards/deck/none', 'cards'], ['cards/game/match', 'cards'],
    ['browse?by=year', 'test'], ['drill', 'test'], ['test/run/x', 'test'], ['test/result/x', 'test'],
    ['plan', 'today'], ['calendar', 'today'], ['plan/2026-10-08', 'plan'], ['calendar/day/2026-10-08', 'calendar'],
    ['search', 'syllabus'], ['dev/anim', 'settings'],
    ['q/gen.algo.dp.001?from=learn%2Falgo.dp%2Fd1', 'learn/algo.dp/d1'], ['q/x?from=today', 'today'],
    ['q/x?from=q%2Fy', 'syllabus'], ['q/x', 'syllabus'], ['q/done', 'syllabus'],
  ]
  for (const [from, to] of rows) test(`${from || '(empty)'} -> ${to}`, () => expect(parentRoute(from)).toBe(to))
  test('a question knows its chapter once it has loaded', () => {
    expect(parentRoute('q/x', (id) => id === 'x' ? 'algo.dp' : undefined)).toBe('syllabus/algo.dp/questions')
  })
  test('old routes are resolved first', () => {
    expect(parentRoute('learn/algo.dp')).toBe('syllabus/algo'); expect(parentRoute('practice/algo.dp')).toBe('syllabus/algo.dp')
    expect(parentRoute('q/x?from=practice%2Falgo.dp')).toBe('syllabus/algo.dp/questions')
  })
})

describe('Nav', () => {
  test('pushed screens add history; back uses history', () => {
    const s = setup('today'); s.nav.armGuard()
    s.nav.go('syllabus'); s.nav.go('syllabus/algo.dp'); s.nav.go('learn/algo.dp/d1')
    expect(s.nav.depth).toBe(4)
    s.nav.back(); expect(s.route()).toBe('syllabus/algo.dp')
    s.nav.back(); expect(s.route()).toBe('syllabus')
  })
  test('go to the same route does not add an entry; replace keeps depth', () => {
    const s = setup('today'); s.nav.armGuard(); s.nav.go('syllabus'); const d = s.nav.depth
    s.nav.go('syllabus'); expect(s.nav.depth).toBe(d)
    s.nav.go('you', true); expect(s.nav.depth).toBe(d); expect(s.route()).toBe('you')
  })
  test('deep link: header back goes to logical parent, replacing the entry', () => {
    const s = setup('syllabus/algo.dp', true)
    s.nav.back(); expect(s.route()).toBe('syllabus/algo'); expect(s.nav.depth).toBe(1)
    expect(s.exited()).toBe(false)
  })
  test('deep linked question returns to its recorded origin', () => {
    const s = setup('q/gen.algo.dp.001?from=learn%2Falgo.dp%2Fd1', true)
    s.nav.back(parentRoute(s.route()))
    expect(s.route()).toBe('learn/algo.dp/d1')
    expect(s.exited()).toBe(false)
  })
  test('back with a custom fallback only when there is no history', () => {
    const s = setup('learn/algo.dp/d1', true)
    s.nav.back(() => s.nav.go('syllabus/algo.dp')); expect(s.route()).toBe('syllabus/algo.dp')
    s.nav.go('learn/algo.dp/d2'); s.nav.back(() => s.nav.go('syllabus')); expect(s.route()).toBe('syllabus/algo.dp')
  })
  test('hardware back from a deep link walks up the parents, then asks before exiting', () => {
    const s = setup('learn/algo.dp/d1', true); s.nav.armGuard()
    s.h.back(); expect(s.route()).toBe('syllabus/algo.dp')
    s.h.back(); expect(s.route()).toBe('syllabus/algo')
    s.h.back(); expect(s.route()).toBe('syllabus')
    s.h.back(); expect(s.route()).toBe('today')
    s.h.back(); expect(s.route()).toBe('today'); expect(s.toasts).toEqual(['Press back again to exit']); expect(s.exited()).toBe(false)
    s.tick(500); s.h.back() // second back within 2 s leaves the app
    expect(s.exited()).toBe(true)
  })
  test('hardware back from a question opened from a reminder: its chapter, once known, then the subject', () => {
    const s = setup('q/x', true, (id) => id === 'x' ? 'algo.dp' : undefined)
    s.nav.armGuard()
    s.h.back(); expect(s.route()).toBe('syllabus/algo.dp/questions')
    s.h.back(); expect(s.route()).toBe('syllabus/algo.dp')
    s.h.back(); expect(s.route()).toBe('syllabus/algo')
  })
  test('an old route never becomes an entry, whichever way it is opened', () => {
    const s = setup('learn/algo.dp/d1', true); s.nav.armGuard()
    s.nav.back('learn/algo.dp'); expect(s.route()).toBe('syllabus/algo.dp')
    s.nav.go('practice/algo.dp?mode=free'); expect(s.route()).toBe('syllabus/algo.dp/questions?mode=free')
    const d = s.nav.depth; s.nav.go('practice/algo.dp?mode=free'); expect(s.nav.depth).toBe(d)
    s.nav.back(); expect(s.route()).toBe('syllabus/algo.dp')
  })
  test('hub -> reader -> its questions, then Back: reader, hub, subject, Syllabus', () => {
    const s = setup('syllabus/algo.dp', true); s.nav.armGuard()
    s.nav.go('learn/algo.dp/d1'); s.nav.go('q/x?from=learn%2Falgo.dp%2Fd1'); s.nav.go('q/y?from=learn%2Falgo.dp%2Fd1', true)
    s.nav.back(); expect(s.route()).toBe('learn/algo.dp/d1')
    s.nav.back(); expect(s.route()).toBe('syllabus/algo.dp')
    s.nav.back(); expect(s.route()).toBe('syllabus/algo')
    s.nav.back(); expect(s.route()).toBe('syllabus')
  })
  test('exit prompt expires after 2 s', () => {
    const s = setup('today', true); s.nav.armGuard()
    s.h.back(); expect(s.toasts.length).toBe(1)
    s.tick(5000); s.h.back(); expect(s.toasts.length).toBe(2); expect(s.exited()).toBe(false)
  })
  test('layers: system back closes the sheet and stays on the route', () => {
    const s = setup('syllabus', true); s.nav.armGuard(); s.nav.go('syllabus/algo.dp')
    let open = true; s.nav.pushLayer(() => { open = false })
    expect(s.nav.layers.length).toBe(1)
    s.h.back(); expect(open).toBe(false); expect(s.route()).toBe('syllabus/algo.dp'); expect(s.nav.layers.length).toBe(0)
    s.nav.back(); expect(s.route()).toBe('syllabus')
  })
  test('layers: closing from the UI drops its history entry', () => {
    const s = setup('today', true); s.nav.armGuard(); s.nav.go('plan')
    const d = s.nav.depth; const id = s.nav.pushLayer(() => {})
    expect(s.nav.depth).toBe(d); s.nav.removeLayer(id)
    expect(s.nav.layers.length).toBe(0); s.nav.back(); expect(s.route()).toBe('today')
  })
  test('navigating while a sheet is open unwinds it first, no dead entries', () => {
    const s = setup('today', true); s.nav.armGuard()
    let open = true; s.nav.pushLayer(() => { open = false })
    s.nav.go('plan'); expect(open).toBe(false); expect(s.route()).toBe('plan')
    s.nav.back(); expect(s.route()).toBe('today')
  })
  test('submit flow: replacing the test route while its leave-guard layer is up leaves [test, result]', () => {
    const s = setup('test', true); s.nav.armGuard(); s.nav.go('test/run/1'); s.nav.pushLayer(() => {})
    s.nav.go('test/result/1', true); expect(s.route()).toBe('test/result/1')
    s.nav.back(); expect(s.route()).toBe('test')
  })
  test('leave-guard: back is intercepted, user stays, guard re-arms', () => {
    const s = setup('test', true); s.nav.armGuard(); s.nav.go('test/run/1')
    let asked = 0
    const arm = () => s.nav.pushLayer(() => { asked++ })
    arm(); s.h.back(); expect(asked).toBe(1); expect(s.route()).toBe('test/run/1')
    arm(); s.h.back(); expect(asked).toBe(2); expect(s.route()).toBe('test/run/1')
    s.nav.back(); expect(s.route()).toBe('test') // user confirmed leaving
  })
  test('tab switches replace the entry, so back does not cycle tabs', () => {
    const s = setup('today', true); s.nav.armGuard()
    s.nav.go('syllabus', true); s.nav.go('you', true); s.nav.go('test', true)
    expect(s.nav.depth).toBe(1)
    s.h.back(); expect(s.route()).toBe('today') // guard turns "test" into its parent
  })
  test('survives a reload: depth is kept from history.state', () => {
    const s = setup('syllabus/algo.dp', false)
    expect(s.nav.depth).toBe(1)
  })
  test('a reload with a sheet open: nothing is open any more, and the first Back leaves the screen', () => {
    const before = setup('today', true); before.nav.armGuard(); before.nav.go('syllabus'); before.nav.go('syllabus/algo.dp')
    before.nav.pushLayer(() => {}); before.nav.pushLayer(() => {}) // a sheet with a picture opened from it
    const s = setup('', false, undefined, before.entries)
    expect(s.h.state).toEqual({ i: 3, l: 0 }); expect(s.route()).toBe('syllabus/algo.dp')
    s.nav.back(); expect(s.route()).toBe('syllabus')
    s.h.back(); expect(s.route()).toBe('today')
  })
  test('a screen that opens a layer or goes on while that step back is still under way waits for it', () => {
    const pops: (() => void)[] = []
    let state: any = { i: 2, l: 1 }
    const h: HistoryLike = { get state() { return state }, pushState: (s) => { state = s }, replaceState: (s) => { state = s }, back: () => h.go(-1), go: (d) => { pops.push(() => { state = { i: 2, l: 1 + d }; nav.onPop() }) } }
    const nav = new Nav(h, { raw: () => 'test/run/1', now: () => 0, toast: () => {}, notify: () => {} })
    expect(nav.init()).toBe(true); nav.pushLayer(() => {}); expect(state).toEqual({ i: 2, l: 1 }); expect(nav.layers).toHaveLength(0)
    pops.shift()!(); expect(nav.layers).toHaveLength(1); expect(state).toEqual({ i: 2, l: 1 }); expect(pops).toHaveLength(0)
  })
  test('the browser never answers that step back: the app goes on anyway', () => {
    let state: any = { i: 2, l: 1 }
    const nav = new Nav({ get state() { return state }, pushState: (s) => { state = s }, replaceState: (s) => { state = s }, back() {}, go() {} }, { raw: () => 'today', now: () => 0, toast: () => {}, notify: () => {} })
    nav.init(); nav.go('plan'); expect(state.l).toBe(1)
    nav.giveUp(); expect(state).toEqual({ i: 3, l: 0 }); nav.giveUp(); expect(state).toEqual({ i: 3, l: 0 })
  })
})
