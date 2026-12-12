/** The client functions against the real server code, in this process, on a throwaway database. Dates are set by hand: the plan's Monday is 2 Nov 2026. */
import { afterAll, beforeEach, describe, expect, mock, setSystemTime, test } from 'bun:test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

Object.assign(process.env, { DATA_DIR: mkdtempSync(join(tmpdir(), 'gate-web-test-')), API_TOKEN: 'tok', SESSION_SECRET: 's', MODULES: 'planner,practice,learn,review,mocks,habits,insights' })
const disk = new Map<string, any>(), local = new Map<string, string>()
mock.module('idb-keyval', () => ({ get: async (k: string) => structuredClone(disk.get(k)), set: async (k: string, v: unknown) => { disk.set(k, structuredClone(v)) }, keys: async () => [...disk.keys()] }))
const realFetch = globalThis.fetch, realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => { local.set(k, v) }, removeItem: (k: string) => { local.delete(k) } } })

const app = (await import('../../server/app')).buildApp()
const { db } = await import('../../server/db')
/** off: no connection. lose: the server gets this write, its answer is lost on the way. */
const net = { off: false, lose: '', sent: [] as string[] }
globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  const line = `${init.method ?? 'GET'} ${url}`
  if (net.off) throw new TypeError('Failed to fetch')
  net.sent.push(line)
  const res = await app.fetch(new Request('http://x' + url, { ...init, headers: { ...(init.headers as any), Authorization: 'Bearer tok' } }))
  if (net.lose && line.includes(net.lose)) { net.lose = ''; throw new TypeError('Failed to fetch') }
  return res
}) as any
const api = await import('./api'), store = await import('./store'), { setToday } = await import('./util')
afterAll(() => { setSystemTime(); globalThis.fetch = realFetch; if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage); else delete (globalThis as any).localStorage })

const at = (day: string, time = '12:00') => { setSystemTime(new Date(`${day}T${time}:00+05:30`)); setToday(day) }
const MON = '2026-11-02', TUE = '2026-11-03', WED = '2026-11-04', THU = '2026-11-05'
const day = (n: number) => new Date(Date.parse('2026-10-26T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const run = (sql: string, ...p: any[]) => db.run(sql, p)
const rows = (where = '1') => db.query(`SELECT * FROM plan_tasks WHERE deleted_at IS NULL AND ${where} ORDER BY date, sort, id`).all() as any[]
const named = (title: string) => rows(`title='${title}' AND status<>'moved'`)
const add = (title: string, date: string, o: Record<string, any> = {}) => { const r = { id: title, title, date, type: 'study', est_minutes: 30, updated_at: '2026-10-01T00:00:00.000Z', ...o }; run(`INSERT INTO plan_tasks(${Object.keys(r).join()}) VALUES (${Object.keys(r).map(() => '?').join()})`, ...Object.values(r)) }

beforeEach(async () => {
  run('PRAGMA foreign_keys=OFF')
  for (const t of ['plan_revisions', 'plan_tasks', 'plan_days', 'weeks', 'phases', 'study_minutes', 'checkins', 'topic_user_notes', 'sync_ops', 'idempotency', 'mistakes', 'card_reviews', 'cards', 'attempts', 'questions', 'topics', 'subjects', 'settings']) run(`DELETE FROM ${t}`)
  run('PRAGMA foreign_keys=ON')
  disk.clear(); local.clear(); Object.assign(net, { off: false, lose: '', sent: [] })
  const u = '2026-10-01T00:00:00.000Z'
  run("INSERT INTO phases VALUES ('x','x',?,?,NULL,?)", day(0), day(20), u)
  for (let w = 0; w < 3; w++) run("INSERT INTO weeks(id,phase_id,week_no,start_date,end_date,updated_at) VALUES (?,'x',?,?,?,?)", 'w' + w, w + 1, day(w * 7), day(w * 7 + 6), u)
  for (let i = 0; i < 21; i++) run('INSERT INTO plan_days(date,week_id,updated_at) VALUES (?,?,?)', day(i), 'w' + Math.floor(i / 7), u)
  run("INSERT INTO subjects(id,name,scope) VALUES ('algo','Algorithms','shared'),('general','General','shared')"); run("INSERT INTO topics(id,subject_id,name,scope,updated_at) VALUES ('algo.sort','algo','Sorting','shared',?)", u)
  await store.initOutbox(); await store.drain(async () => 'ok'); await store.discard((await store.rejected()).map((x) => x.id)); store.setSync({ offline: false, queued: 0, failed: 0, syncing: false })
  at(MON)
})

describe('clearing the pile-up', () => {
  /** A week that was not worked on: on Monday the server itself moves its 12 tasks on. Beside them the plan of this week. */
  const plan = async () => {
    for (let i = 0; i < 12; i++) add('Old ' + i, day(i % 5), { est_minutes: 55, type: 'revision' })
    add('Own Monday', MON); add('Own Thursday', THU, { subject_id: 'algo', topic_id: 'algo.sort', time_block: '09:00-10:00' }); add('Gym', TUE, { type: 'gym', fixed: 1 })
    await api.getToday()
    run("UPDATE plan_tasks SET status='doing' WHERE date='2026-11-06' AND carried_over_from IS NOT NULL")
    const pile = rows("carried_over_from IS NOT NULL AND status='todo'"); if (process.env.SHOW) console.log(pile.map((t) => t.title + ' ' + t.date + ' ' + t.est_minutes).join('; ')); expect(pile[0].date).toBe(MON); return pile
  }
  const same = (ts: any[]) => ts.map(({ updated_at, ...t }) => t)

  test('every task keeps its id, and only moved, open ones are put aside', async () => {
    const pile = await plan(), before = rows(), n = net.sent.length
    expect(await api.clearPileUp()).toBeTruthy()
    const after = rows(), ids = new Set(pile.map((t) => t.id))
    expect(same(after)).toEqual(same(before).map((t) => (ids.has(t.id) ? { ...t, status: 'skipped' } : t)))
    expect(net.sent.slice(n).filter((x) => !x.startsWith('GET'))).toHaveLength(1)
    await api.undoClearOut(); expect(same(rows())).toEqual(same(before))
  })
  test('A: a task that was moved to another day and finished stays finished after Undo', async () => {
    await plan(); await api.clearPileUp()
    const id = named('Own Thursday')[0].id
    await api.patchTask(id, { date: MON }); await api.completeTask(id, 30)
    at(TUE); await api.undoClearOut()
    expect(named('Own Thursday')).toMatchObject([{ date: MON, status: 'done', done_minutes: 30 }])
  })
  test('B: a task the server moved on after the clear-out is there once after Undo', async () => {
    const pile = await plan(); await api.clearPileUp()
    at(TUE); await api.getToday(); await api.undoClearOut()
    expect(named('Own Monday')).toHaveLength(1)
    expect(rows("title LIKE 'Old%' AND status='todo'")).toHaveLength(pile.length)
    at(WED); await api.getToday(); expect(named('Own Monday')).toHaveLength(1)
  })
  test('Undo leaves alone what was finished, put back or put aside by hand since', async () => {
    const [a, b, c] = await plan(); await api.clearPileUp(); at(MON, '13:00')
    await api.completeTask(a.id, 20); await api.patchTask(b.id, { status: 'todo' }); at(MON, '13:05'); await api.patchTask(b.id, { status: 'skipped' }); await api.patchTask(c.id, { status: 'todo', est_minutes: 10 })
    at(TUE); await api.undoClearOut()
    const now = new Map(rows().map((t) => [t.id, t]))
    expect(now.get(a.id)).toMatchObject({ status: 'done', done_minutes: 20 }); expect(now.get(b.id).status).toBe('skipped'); expect(now.get(c.id)).toMatchObject({ est_minutes: 10 })
  })
  test('the answer to the clear-out gets lost: the next tap finds it, and it can be undone', async () => {
    const before = (await plan(), rows())
    net.lose = 'POST /api'
    await expect(api.clearPileUp()).rejects.toThrow()
    store.setSync({ offline: false })
    expect(await api.clearPileUp()).toBeTruthy()
    await api.undoClearOut(); expect(same(rows())).toEqual(same(before))
  })
  test('the answer to Undo gets lost: the next tap still brings everything back, and finished work stays', async () => {
    const pile = await plan(); await api.clearPileUp()
    await api.completeTask(named('Own Thursday')[0].id, 30)
    net.lose = 'POST /api'
    await expect(api.undoClearOut()).rejects.toThrow()
    store.setSync({ offline: false }); await api.undoClearOut()
    expect(named('Own Thursday')[0].status).toBe('done'); expect(rows("title LIKE 'Old%' AND status='todo'")).toHaveLength(pile.length)
  })
  test('no connection: nothing changes, and the clear-out before it can still be undone', async () => {
    const pile = await plan(); const first = await api.clearPileUp()
    at(TUE); await api.getToday(); add('Late', TUE, { carried_over_from: 'Old 1' }); const before = rows()
    net.off = true; await expect(api.clearPileUp()).rejects.toThrow(); net.off = false; store.setSync({ offline: false }); expect(rows()).toEqual(before)
    const second = await api.clearPileUp(); expect(second).not.toBe(first); expect(named('Late')[0].status).toBe('skipped')
    await api.undoClearOut(second!); expect(named('Late')[0].status).toBe('todo'); expect(rows("title LIKE 'Old%' AND status='skipped'")).toHaveLength(pile.length)
    await api.undoClearOut(first!); expect(rows("title LIKE 'Old%' AND status='todo'")).toHaveLength(pile.length)
  })
  test('a pile bigger than one request, with the connection lost halfway', async () => {
    for (let i = 0; i < 620; i++) add('Big ' + i, THU, { carried_over_from: 'Big 0' })
    add('Own', THU)
    const posts = () => net.sent.filter((x) => x.includes('sync/push')).length
    const send = globalThis.fetch; let n = 0
    globalThis.fetch = (async (u: string, o: any) => { if (u.includes('sync/push') && ++n === 2) throw new TypeError('Failed to fetch'); return send(u, o) }) as any
    await expect(api.clearPileUp()).rejects.toThrow(); globalThis.fetch = send
    expect(rows("status='skipped'")).toHaveLength(500)
    const id = await api.clearPileUp(); expect(rows("status='skipped'")).toHaveLength(620); expect(posts()).toBe(2)
    await api.undoClearOut(id!); expect(rows("status='todo'")).toHaveLength(621)
  })
})

describe('saved without a connection, then opened again', () => {
  const offline = () => { net.off = true; store.setSync({ offline: true }) }
  const online = () => { net.off = false; store.setSync({ offline: false }) }
  const mistake = (i: number) => {
    run("INSERT INTO questions(id,source,topic_id,type,stem,options,answer,marks,difficulty,created_at,updated_at) VALUES (?,'generated','algo.sort','MCQ','?','[]','A',1,1,'x','x')", 'q' + i)
    run("INSERT INTO mistakes(id,question_id,stage,due_on,status,created_at,updated_at) VALUES (?,?,0,?,'open',?,?)", 'm' + i, 'q' + i, MON, day(0), day(0))
  }
  test('a note: the page shows the new text, and the next save builds on it', async () => {
    await api.putNote('algo.sort', 'Long note'); await api.getNote('algo.sort')
    offline(); await api.putNote('algo.sort', 'Long note, line 2'); expect(await api.getNote('algo.sort')).toBe('Long note, line 2')
    online(); expect(await api.getNote('algo.sort')).toBe('Long note, line 2') // the server does not have it yet
    await api.flush(); offline(); expect(await api.getNote('algo.sort')).toBe('Long note, line 2')
    online(); expect(await api.getNote('algo.sort')).toBe('Long note, line 2')
  })
  test('a check-in: the form starts from what was saved before', async () => {
    await api.getCheckin(MON); offline()
    await api.putCheckin(MON, { sleep_hours: 6, notes: 'Good day', study_minutes: { algo: 40 } })
    expect(await api.getCheckin(MON)).toMatchObject({ exists: true, sleep_hours: 6, notes: 'Good day', manual_minutes: { algo: 40 }, study_minutes_total: 40 })
    await api.putCheckin(MON, { gym_done: true }); online(); await api.flush()
    expect(db.query('SELECT * FROM checkins WHERE date=?').get(MON)).toMatchObject({ sleep_hours: 6, notes: 'Good day', gym_done: 1 })
  })
  test('mistakes: done once, they are not offered again, and each moves on one step', async () => {
    for (let i = 0; i < 4; i++) mistake(i)
    await api.getToday(); expect(await api.getMistakes()).toHaveLength(4)
    offline(); for (const m of await api.getMistakes()) await api.reviewMistake(m.id, true)
    expect(await api.getMistakes()).toHaveLength(0); expect((await api.getToday()).due.mistakes).toBe(0)
    online(); expect(await api.getMistakes()).toHaveLength(0)
    await api.flush(); offline(); expect(await api.getMistakes()).toHaveLength(0)
    expect(db.query('SELECT stage, due_on FROM mistakes').all()).toEqual(Array(4).fill({ stage: 1, due_on: day(14) }))
  })
  test('cards: rated once, they are not offered again', async () => {
    run("INSERT INTO cards(id,topic_id,kind,front,back,due_on,created_at,updated_at) VALUES ('c1','algo.sort','qa','a','b',?,'x','x')", MON)
    expect(await api.getDueCards(5)).toHaveLength(1); await api.getDueCards(); offline()
    await api.reviewCard('c1', 4); expect(await api.getDueCards(5)).toHaveLength(0); expect(await api.getDueCards()).toHaveLength(0)
    online(); await api.flush(); expect(db.query("SELECT reps, interval_d FROM cards").get()).toEqual({ reps: 1, interval_d: 1 })
  })
  test('weekly goals: the second tick keeps the first', async () => {
    run(`UPDATE weeks SET macro_goals='[{"id":"a","text":"A","done":false},{"id":"b","text":"B","done":false}]' WHERE id='w1'`)
    const goals = async () => (await api.getFullPlan()).weeks.find((w) => w.id === 'w1')!.macro_goals
    const tick = async (id: string) => api.patchWeek('w1', { macro_goals: (await goals()).map((g) => (g.id === id ? { ...g, done: true } : g)) })
    await goals(); offline(); await tick('a'); await tick('b'); online(); await api.flush()
    expect((await goals()).map((g) => g.done)).toEqual([true, true])
  })
  test('tasks: a finished one stays ticked in Plan, a moved one is on its new day', async () => {
    add('One', MON); add('Two', MON); const on = async (d: string) => (await api.getFullPlan()).days.find((x) => x.date === d)!.tasks.map((t) => `${t.title} ${t.status}`)
    await api.getToday(); await on(MON); offline()
    await api.completeTask('One', 30); await api.patchTask('Two', { date: THU })
    for (const back of [offline, online]) { back(); expect(await on(MON)).toEqual(['One done']); expect(await on(THU)).toEqual(['Two todo']); expect((await api.getToday()).day!.tasks.map((t) => t.status)).toEqual(['done']) }
    await api.patchTask('Two', { date: MON }); expect(await on(MON)).toHaveLength(2)
  })
  test('a save the server turned down holds up nothing after it', async () => {
    add('One', MON); add('Old', THU, { carried_over_from: 'One' }); await api.getToday(); offline(); await api.completeTask('One', 30)
    run("UPDATE plan_tasks SET deleted_at='x' WHERE id='One'"); online(); await api.flush()
    expect(store.syncState()).toMatchObject({ queued: 1, failed: 1 })
    expect(await api.patchTask('Old', { est_minutes: 20 })).toMatchObject({ est_minutes: 20 }) // the server's answer, not "queued"
    expect(await api.clearPileUp()).toBeTruthy(); await api.undoClearOut(); expect(named('Old')[0].status).toBe('todo')
  })
})

test('several tasks go in together: when one day is outside the plan, none of them is added', async () => {
  const t = (title: string, date: string) => ({ title, date, type: 'revision', est_minutes: 30 })
  await expect(api.addTasks([t('A', TUE), t('B', WED), t('C', '2027-06-01')])).rejects.toThrow(); expect(rows()).toHaveLength(0)
  await api.addTasks([t('A', TUE), t('B', WED)]); expect(rows().map((x) => x.title)).toEqual(['A', 'B'])
})
test('with the plan turned off there is nothing to set up', async () => {
  run("INSERT INTO settings(key,value,updated_at) VALUES ('module.planner','0','x')"); expect(await api.getOnboardingStatus()).toEqual({ needs_setup: false })
})
