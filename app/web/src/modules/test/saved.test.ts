import { describe, expect, test } from 'bun:test'
import { blank, countStates, forget, given, isNumber, openTests, read, save, stateOf, type Ans } from './saved'

/** localStorage as a Map. `full` refuses to write, like private mode. */
const store = (full = false) => {
  const m = new Map<string, string>()
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('quota'); m.set(k, v) }, removeItem: (k: string) => { m.delete(k) }, key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size } }
}
const ans = (p: Partial<Ans>): Ans => ({ ...blank(), visited: true, ...p })
const mcq = { id: 'q1', type: 'MCQ' as const }, nat = { id: 'q2', type: 'NAT' as const }

describe('answers', () => {
  test('letters in order, numbers trimmed, "" for none', () => {
    expect(given(mcq, ans({ sel: ['C', 'A'] }))).toBe('A,C')
    expect(given(nat, ans({ nat: ' 2.5 ' }))).toBe('2.5')
    expect(given(nat, ans({ sel: ['A'] }))).toBe('')
    expect(given(mcq)).toBe('')
  })
  test('the five states of the question list', () => {
    expect(stateOf(mcq)).toBe('nv')
    expect(stateOf(mcq, blank())).toBe('nv')
    expect(stateOf(mcq, ans({}))).toBe('na')
    expect(stateOf(mcq, ans({ sel: ['B'] }))).toBe('a')
    expect(stateOf(mcq, ans({ marked: true }))).toBe('m')
    expect(stateOf(mcq, ans({ marked: true, sel: ['B'] }))).toBe('am')
    expect(countStates([mcq, nat], { q1: ans({ sel: ['A'] }) })).toEqual({ nv: 1, na: 0, a: 1, m: 0, am: 0 })
  })
  test('what is not a number yet', () => {
    for (const s of ['', '3', '-2.50', '.5', '1e3']) expect(isNumber(s)).toBe(true)
    for (const s of ['-', '1.2.3', '2-']) expect(isNumber(s)).toBe(false)
  })
})

describe('keeping them', () => {
  test('comes back as saved, and an entry from before the redesign still opens', () => {
    const s = store()
    save('x', { a: { q1: ans({ sel: ['B'] }) }, cur: 3 }, s)
    expect(read('x', s)).toEqual({ a: { q1: ans({ sel: ['B'] }) }, cur: 3 })
    s.m.set('gate.test.y', '{"a":{}}'); expect(read('y', s)).toEqual({ a: {}, cur: 0 })
    s.m.set('gate.test.z', '{broken'); expect(read('z', s)).toBeNull()
  })
  test('storage refuses: still there for this visit', () => {
    const s = store(true)
    save('mem', { a: { q1: ans({ nat: '4' }) }, cur: 0 }, s)
    expect(read('mem', s)?.a.q1.nat).toBe('4')
    forget('mem', s); expect(read('mem', s)).toBeNull()
  })
})

describe('tests that were not handed in', () => {
  const now = Date.parse('2026-12-12T10:00:00Z'), min = 60_000
  const entry = (started: number, a = {}) => ({ a, cur: 0, kind: 'quick', n: 10, allowed: 900, started })
  test('a running one, with the time that is left', () => {
    const s = store(); save('a', entry(now - 5 * min, { q1: ans({ sel: ['A'] }) }), s)
    expect(openTests([], now, s)).toEqual([{ id: 'a', kind: 'quick', n: 10, done: 1, left: 600 }])
  })
  test('time is up: kept while it holds answers, dropped when it holds none', () => {
    const s = store(); save('a', entry(now - 60 * min, { q1: ans({ sel: ['A'] }) }), s); save('b', entry(now - 60 * min, { q1: ans({}) }), s)
    expect(openTests([], now, s).map((x) => [x.id, x.left])).toEqual([['a', 0]])
    expect(read('a', s)).not.toBeNull(); expect(read('b', s)).toBeNull()
  })
  test('handed in elsewhere: forgotten', () => {
    const s = store(); save('a', entry(now), s)
    expect(openTests([{ id: 'a', kind: 'quick', submitted_at: '2026-12-12T09:59:00Z', allowed_s: 900 }], now, s)).toEqual([])
    expect(read('a', s)).toBeNull()
  })
  test('an old entry takes kind and time from the server; unknown to both, it is left alone', () => {
    const s = store(); save('a', { a: { q1: ans({ sel: ['A'] }) }, cur: 0 }, s)
    expect(openTests([], now, s)).toEqual([]); expect(read('a', s)).not.toBeNull()
    expect(openTests([{ id: 'a', kind: 'mock', started_at: '2026-12-12T09:00:00Z', submitted_at: null, allowed_s: 10800 }], now, s)).toEqual([{ id: 'a', kind: 'mock', n: 0, done: 1, left: 7200 }])
  })
})
