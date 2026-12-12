import { describe, expect, test } from 'bun:test'
import fixture from './marks.fixture.json'
import { addDays } from './util'
import { activePaper, afterAnswer, asked, fills, frac, isStale, marks, marksText, need, nextChapter, paperSheet, rightPerCell, stateOf, toNextCell, why, type Paper, type Weightage } from './marks'
import type { Topic } from './types'

// marks.fixture.json is GET /weightage and GET /topics of 12 Dec 2026 without anyone's progress.
const W = fixture.weightage as Weightage
const DAY = '2026-12-12'
type P = { done?: number; right?: number; on?: string }
const bank = (p: Record<string, P> = {}): Topic[] => (fixture.topics as [string, string | null, string, number][]).map(([id, parent_id, name, question_count]) => ({
  id, parent_id, name, question_count, scope: 'shared',
  progress: { questions_done: p[id]?.done ?? p[id]?.right ?? 0, questions_correct: p[id]?.right ?? 0, last_studied_on: p[id]?.on ?? (p[id] ? DAY : null) },
}))
const ch = (id: string, p: P = {}) => bank({ [id]: p }).find((t) => t.id === id)!
const row = (id: string, p: Record<string, P>, paper: Paper = 'CS', day = DAY) => paperSheet(paper, bank(p), W, day)!.rows.find((r) => r.id === id)!
/** Invented: a first evening a while back, with a few answers in aptitude, Algorithms and Foundations. */
const SOME: Record<string, P> = {
  'algo.complexity': { done: 11, right: 8, on: '2026-11-01' }, 'found.algebra': { done: 4, right: 4, on: '2026-11-02' },
  'ga.quant': { done: 2, right: 2, on: '2026-11-01' }, 'ga.verbal': { done: 1, right: 1, on: '2026-11-01' },
  'ga.analytical': { done: 1, right: 1, on: '2026-11-01' }, 'ga.spatial': { done: 1, right: 1, on: '2026-11-01' },
}
const ZERO: Record<string, P> = {}
const children = (s: string) => fixture.topics.filter((t) => t[1] === s).map((t) => t[0] as string)
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

describe('chapter', () => {
  test('need is a fifth of the questions, between 10 and 20', () => {
    expect(need(ch('ga.quant'))).toBe(20)       // 164 questions
    expect(need(ch('algo.complexity'))).toBe(17) // 85
    expect(need(ch('la.lu'))).toBe(10)          // 27
    for (const t of bank()) if (W.CS!.chapters[t.id] || W.DA!.chapters[t.id]) expect(need(t)).toBeLessThanOrEqual(t.question_count!)
  })
  test('state follows answers, not reading', () => {
    expect(stateOf(ch('la.lu'))).toBe('new')
    expect(stateOf(ch('la.lu', { done: 1, right: 0 }))).toBe('started')
    expect(stateOf(ch('la.lu', { right: 9 }))).toBe('started')
    expect(stateOf(ch('la.lu', { right: 10 }))).toBe('covered')
    expect(frac(ch('la.lu', { right: 25 }))).toBe(1)
    expect(stateOf({ id: 'x.y', name: '', parent_id: 'x', scope: 'cs' })).toBe('new') // no progress object at all
  })
  test('stale after 21 days, and only when covered', () => {
    expect(isStale(ch('la.lu', { right: 10, on: addDays(DAY, -21) }), DAY)).toBe(false)
    expect(isStale(ch('la.lu', { right: 10, on: addDays(DAY, -22) }), DAY)).toBe(true)
    expect(isStale(ch('la.lu', { right: 5, on: addDays(DAY, -60) }), DAY)).toBe(false)
  })
})

describe('sheet', () => {
  test('cells total 100 and match the printed sheets', () => {
    expect(paperSheet('CS', bank(), W, DAY)!.rows.map((r) => r.cells)).toEqual([15, 10, 8, 8, 8, 8, 8, 8, 7, 7, 6, 3, 3, 1])
    expect(paperSheet('DA', bank(), W, DAY)!.rows.map((r) => r.cells)).toEqual([18, 15, 14, 12, 10, 9, 8, 7, 6, 1])
  })
  test('every weighted id exists and chapters add up to their subject', () => {
    const ids = new Set(bank().map((t) => t.id))
    for (const p of ['CS', 'DA'] as const) for (const [s, avg] of Object.entries(W[p]!.subjects)) {
      expect(ids.has(s)).toBe(true)
      expect(Math.abs(sum(children(s).map((c) => W[p]!.chapters[c]?.avg_marks ?? 0)) - avg)).toBeLessThan(0.16)
    }
    for (const p of ['CS', 'DA'] as const) for (const c of Object.keys(W[p]!.chapters)) expect(ids.has(c)).toBe(true)
  })
  test('all zero: 100 outlines, no half cell', () => {
    for (const p of ['CS', 'DA'] as const) {
      const s = paperSheet(p, bank(ZERO), W, DAY)!
      expect(s.covered).toBe(0)
      expect(s.rows.every((r) => !r.filled && !r.half && !r.stale)).toBe(true)
    }
  })
  test('some progress: one mark covered on each paper', () => {
    const cs = paperSheet('CS', bank(SOME), W, DAY)!, da = paperSheet('DA', bank(SOME), W, DAY)!
    const touched = (s: typeof cs) => s.rows.filter((r) => r.filled || r.half).map((r) => [r.id, r.filled, r.half, r.stale])
    expect([cs.covered, da.covered]).toEqual([1, 1])
    expect(touched(cs)).toEqual([['ga', 1, 1, 0], ['algo', 0, 1, 0]])
    expect(touched(da)).toEqual([['ga', 1, 1, 0]]) // complexity is not on the DA paper
  })
  test('three right answers in Quantitative aptitude fill the first cell', () => {
    expect(rightPerCell(ch('ga.quant'), 'CS', W)).toBe(3)
    expect(row('ga', { 'ga.quant': { right: 2 } })).toMatchObject({ filled: 0, half: 1 })
    expect(row('ga', { 'ga.quant': { right: 3 } })).toMatchObject({ filled: 1, half: 1 })
  })
  test('one wrong answer shows as a half cell', () => {
    expect(row('prob', { 'prob.axioms': { done: 1, right: 0 } })).toMatchObject({ filled: 0, half: 1 })
  })
  test('the last cell waits for every weighted chapter', () => {
    const all = Object.fromEntries(children('ga').map((c) => [c, { right: 20 }]))
    expect(row('ga', all)).toMatchObject({ filled: 15, half: 0 })
    expect(row('ga', { ...all, 'ga.spatial': { right: 10 } })).toMatchObject({ filled: 14, half: 1 }) // 1 short of need 11
  })
  test('a one cell subject fills at one mark gained', () => {
    const calc = { 'calc.limits': { right: 10 }, 'calc.mvt_integration': { right: 10 } }
    expect(row('calc', calc)).toMatchObject({ cells: 1, filled: 1, half: 0 }) // calc.maxmin still untouched
    expect(row('calc', { 'calc.limits': { right: 5 } })).toMatchObject({ cells: 1, filled: 0, half: 1 })
  })
  test('a chapter that is not in this paper does not mark its row', () => {
    expect(W.DA!.chapters['algo.complexity']).toBeUndefined()
    expect(row('algo', { 'algo.complexity': { right: 7 } }, 'DA')).toMatchObject({ filled: 0, half: 0 })
    expect(row('algo', { 'algo.complexity': { right: 7 } }, 'CS')).toMatchObject({ filled: 0, half: 1 })
  })
  test('filled never exceeds cells, stale never exceeds filled, at any amount of work', () => {
    let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let k = 0; k < 60; k++) {
      const p = Object.fromEntries(bank().filter((t) => t.parent_id).map((t) => [t.id, { right: Math.floor(rnd() * 24 * (k / 30)), on: addDays(DAY, -Math.floor(rnd() * 50)) }]))
      for (const paper of ['CS', 'DA'] as const) {
        const s = paperSheet(paper, bank(p), W, DAY)!
        expect(sum(s.rows.map((r) => r.cells))).toBe(100)
        expect(s.covered).toBe(sum(s.rows.map((r) => r.filled)))
        for (const r of s.rows) { expect(r.filled + r.half).toBeLessThanOrEqual(r.cells); expect(r.stale).toBeLessThanOrEqual(r.filled) }
      }
    }
  })
  test('time never takes a cell away, it only clips corners', () => {
    const p = { 'ga.quant': { right: 20, on: DAY }, 'coa.memory': { right: 30, on: DAY }, 'ds.c': { right: 4, on: DAY } }
    const now = paperSheet('CS', bank(p), W, DAY)!, later = paperSheet('CS', bank(p), W, addDays(DAY, 400))!
    expect(later.covered).toBe(now.covered)
    expect(now.rows.every((r) => r.stale === 0)).toBe(true)
    expect(later.rows.filter((r) => r.stale).map((r) => [r.id, r.stale])).toEqual([['ga', 6], ['coa', 3]])
  })
  test('everything covered is 100', () => {
    const all = Object.fromEntries(bank().filter((t) => t.parent_id).map((t) => [t.id, { right: 99 }]))
    expect(paperSheet('CS', bank(all), W, DAY)!.covered).toBe(100)
    expect(paperSheet('DA', bank(all), W, DAY)!.covered).toBe(100)
    expect(nextChapter('CS', bank(all), W)).toBeUndefined()
  })
  test('no weightage yet: no sheet', () => { expect(paperSheet('CS', bank(), { CS: null, DA: null }, DAY)).toBeNull() })
})

describe('next chapter', () => {
  test('all zero: the most marks in this paper first', () => {
    expect(nextChapter('CS', bank(ZERO), W)!.id).toBe('ga.quant')
    expect(nextChapter('DA', bank({ 'ga.quant': { right: 20 } }), W)!.id).toBe('ds.python')
    expect(nextChapter('CS', bank({ 'ga.quant': { right: 20 } }), W)!.id).toBe('ds.c')
  })
  test('a started chapter wins, the latest first, marks break the tie', () => {
    expect(nextChapter('CS', bank({ 'db.er': { right: 1, on: '2026-12-01' }, 'ga.quant': { right: 1, on: '2026-11-01' } }), W)!.id).toBe('db.er')
    expect(nextChapter('CS', bank(SOME), W)!.id).toBe('ga.quant')
  })
  test('never Foundations, never a chapter without marks in this paper', () => {
    const p = { 'found.algebra': { right: 3, on: DAY }, 'algo.complexity': { right: 7, on: DAY } }
    expect(nextChapter('DA', bank(p), W)!.id).toBe('ga.quant')
    expect(nextChapter('CS', bank(p), W)!.id).toBe('algo.complexity')
    expect(nextChapter('CS', bank(p), W, 'found')).toBeUndefined()
  })
  test('limited to one subject', () => {
    expect(nextChapter('CS', bank(), W, 'coa')!.id).toBe('coa.memory')
    expect(nextChapter('DA', bank(), W, 'coa')).toBeUndefined()
  })
})

describe('after an answer', () => {
  const q = { topic_id: 'ga.quant' }
  test('the third right answer covers a mark', () => {
    const r = afterAnswer(bank({ 'ga.quant': { right: 2 } }), W, 'CS', q, undefined, true, DAY)
    expect(r).toMatchObject({ rise: 1, covered: 1, row: { id: 'ga', name: 'General Aptitude', filled: 1, cells: 15 } })
  })
  test('a whole session, one call after another', () => {
    let topics = bank(ZERO); const rises: number[] = []
    for (let i = 0; i < 6; i++) { const r = afterAnswer(topics, W, 'CS', q, null, true, DAY); topics = r.topics; rises.push(r.rise) }
    expect(rises).toEqual([0, 0, 1, 0, 0, 1])
    expect(topics.find((t) => t.id === 'ga.quant')!.progress).toMatchObject({ questions_done: 6, questions_correct: 6, last_studied_on: DAY })
  })
  test('only the latest attempt of a question counts', () => {
    const t = bank({ 'ga.quant': { done: 3, right: 2 } })
    expect(afterAnswer(t, W, 'CS', q, { correct: true }, true, DAY).rise).toBe(0)     // right again: nothing new
    expect(afterAnswer(t, W, 'CS', q, { correct: false }, true, DAY).rise).toBe(1)    // fixed an old mistake
    const back = afterAnswer(bank({ 'ga.quant': { right: 3 } }), W, 'CS', q, { correct: true }, false, DAY)
    expect([back.rise, back.covered]).toEqual([0, 0])                                 // never a negative gain
  })
  test('wrong answers, Foundations and the other paper cover nothing', () => {
    expect(afterAnswer(bank({ 'ga.quant': { right: 2 } }), W, 'CS', q, null, false, DAY).rise).toBe(0)
    expect(afterAnswer(bank(), W, 'CS', { topic_id: 'found.algebra' }, null, true, DAY)).toMatchObject({ rise: 0, row: undefined })
    expect(afterAnswer(bank({ 'algo.complexity': { right: 16 } }), W, 'DA', { topic_id: 'algo.complexity' }, null, true, DAY).rise).toBe(0)
  })
  test('does not touch its input', () => {
    const t = bank(SOME), copy = structuredClone(t)
    afterAnswer(t, W, 'CS', q, null, true, DAY); expect(t).toEqual(copy)
  })
})

describe('to the next cell', () => {
  const left = (id: string, p: Record<string, P> = {}, paper: Paper = 'CS') => { const t = bank(p); return toNextCell(t.find((x) => x.id === id)!, t, paper, W) }
  test('counts the right answers that are still missing', () => {
    expect([0, 1, 2, 3, 4].map((right) => left('ga.quant', { 'ga.quant': { right } }))).toEqual([3, 2, 1, 3, 2])
  })
  test('it is the answer after which a cell fills, on any amount of work', () => {
    for (const p of [{}, SOME, { 'ga.quant': { right: 19 } }, { 'ds.c': { right: 12 }, 'ds.recursion': { right: 3 } }] as Record<string, P>[]) for (const id of ['ga.quant', 'ds.c', 'algo.complexity']) {
      const c = bank(p).find((t) => t.id === id)!, n = left(id, p)!, add = (k: number) => row(c.parent_id!, { ...p, [id]: { ...p[id], right: (p[id]?.right ?? 0) + k } }).filled
      if ((c.progress!.questions_correct ?? 0) + n > need(c)) continue // it goes on in another chapter
      expect(add(n)).toBe(add(0) + 1); expect(add(n - 1)).toBe(add(0))
    }
  })
  test('a chapter worth less than a mark: the rest comes from the chapters that follow', () => {
    expect(rightPerCell(ch('algo.dp'), 'CS', W)).toBeUndefined()
    const n = left('algo.dp')!; expect(n).toBeGreaterThan(need(ch('algo.dp'))); expect(n).toBeLessThan(30)
  })
  test('nothing to fill: no marks in this paper, Foundations, or everything is covered', () => {
    expect(left('algo.complexity', {}, 'DA')).toBeUndefined(); expect(left('found.algebra')).toBeUndefined()
    expect(left('ga.quant', Object.fromEntries(children('ga').map((c) => [c, { right: 20 }])))).toBeUndefined()
  })
})

test('words', () => {
  expect(why(ch('ga.quant'), 'CS', W)).toBe('About 7 marks a paper, asked every year')
  expect(why(ch('os.process'), 'CS', W)).toBe('About 1 mark a paper, asked in 8 of the last 10 years')
  expect(why(ch('algo.dp'), 'CS', W)).toBe('Under 1 mark a paper, asked in 4 of the last 10 years')
  expect(why(ch('calc.limits'), 'DA', W)).toBe('About 3 marks a paper, asked in 2 of 3 papers so far')
  expect(why(ch('coa.memory'), 'DA', W)).toBe('Not asked in DA papers so far')
  expect(asked(ch('ga.spatial'), 'CS', W)).toBe('Asked in 7 of the last 10 years')
  expect([0, 0.07, 0.93, 1.4, 6.73].map(marksText)).toEqual(['-', '<1', '<1', '1', '7'])
  expect(marks(ch('ga.quant'), 'DA', W)).toBe(7)
  expect(fills(ch('ga.quant'), 'CS', W)).toBe('3 right answers fill a cell.')
  expect(fills(ch('algo.dp'), 'CS', W)).toBe('Part of one mark. 10 right answers cover this chapter.')
  expect(rightPerCell(ch('algo.dp'), 'CS', W)).toBeUndefined()
  expect(fills(ch('found.algebra'), 'CS', W)).toBe('')
})

test('paper in use', () => {
  expect(activePaper({ papers: 'both', paperView: 'DA' })).toBe('DA')
  expect(activePaper({ papers: 'DA', paperView: 'CS' })).toBe('DA')
  expect(activePaper({ papers: 'CS', paperView: 'DA' })).toBe('CS')
})
