import { beforeEach, describe, expect, test } from 'bun:test'
import { setModules } from '../index'
import { afterReading, buildPath, inPathOrder, sessionIds } from '../practice/path'
import { chapterStep, pickFive } from './continue'
import type { Concept, Q, Topic } from '../../types'

const DAY = '2026-12-12'
const on = (...off: string[]) => setModules(['learn', 'practice', 'review'].map((id) => ({ id, available: true, enabled: !off.includes(id) })))
const ch = (right: number, last: string | null = DAY, done = right): Topic => ({ id: 'ga.quant', name: 'Quantitative aptitude', parent_id: 'ga', scope: 'shared', question_count: 100, progress: { questions_done: done, questions_correct: right, last_studied_on: last } })
const concepts = ['a1', 'a2', 'a3'].map((atom_id, i): Concept => ({ topic_id: 'ga.quant', atom_id, name: `Concept ${'ABC'[i]}`, one_line: '', has_card: true }))
const read = (...a: string[]) => new Map(a.map((x) => ['ga.quant/' + x, 'got_it']))
const step = (c: Topic, r = read(), cs = concepts) => chapterStep(c, cs, r, DAY)
beforeEach(() => on())

describe('what continues a chapter', () => {
  test('new: the first concept', () => expect(step(ch(0))).toMatchObject({ title: 'Start Concept A', line: 'Concept 1 of 3, about 5 min', atom: 'a1', to: 'learn/ga.quant/a1' }))
  test('new, but something was read: the first unread one', () => expect(step(ch(0), read('a1'))).toMatchObject({ title: 'Continue Concept B', to: 'learn/ga.quant/a2' }))
  test('started: the next unread concept, also when a later one was read', () => expect(step(ch(4), read('a1', 'a3'))).toMatchObject({ title: 'Continue Concept B', line: 'Concept 2 of 3, about 5 min' }))
  test('all read: five questions', () => {
    expect(step(ch(7), read('a1', 'a2', 'a3'))).toMatchObject({ title: 'Practise 5 questions', line: '7 of 20 right so far' })
    expect(step(ch(0, null, 2), read('a1', 'a2', 'a3'))?.line).toBe('0 of 20 right so far')
  })
  test('no concepts: five questions', () => expect(step(ch(0), read(), [])?.title).toBe('Practise 5 questions'))
  test('covered: mixed practice, even with unread concepts; after 3 weeks a check', () => {
    expect(step(ch(20))).toMatchObject({ title: 'Mixed practice, 10 questions', line: 'This chapter with others' })
    expect(step(ch(20, '2026-11-10'))).toMatchObject({ title: 'Check again, 5 questions', line: 'Last done 10 Nov' })
  })
  test('modules off', () => {
    on('learn'); expect(step(ch(0))?.title).toBe('Practise 5 questions')
    on('practice'); expect(step(ch(20))?.title).toBe('Continue Concept A'); expect(step(ch(0), read('a1', 'a2', 'a3'))).toBeUndefined()
  })
})

const q = (id: string, p: Partial<Q> = {}) => ({ id, source: 'generated', level: 1, difficulty: 1, pre2017: false, topic_id: 'ga.quant', ...p }) as Q
const bank = [q('p1', { source: 'official', level: undefined, difficulty: 4, year: 2020 }), q('p2', { source: 'official', level: undefined, difficulty: 2, year: 2019 }), q('old', { source: 'official', level: undefined, pre2017: true, year: 2010 }),
  q('l3', { level: 3 }), q('l1b', { order_in_topic: 2 }), q('l1a', { order_in_topic: 1 }), q('l2', { level: 2 })]

describe('question sets', () => {
  test('after reading a concept: three, easy to hard; levels 4 and 5 wait for the first right answer', () => {
    const on = (id: string, level: number) => q(id, { level, atoms: ['a1'] }), qs = [on('l4', 4), on('l1', 1), on('l5', 5), on('l3', 3), q('other', { atoms: ['a2'] }), q('paper', { source: 'official', atoms: ['a1'] })]
    expect(afterReading(qs, 'ga.quant', 'a1', () => false, true)).toEqual(['l1', 'l3'])
    expect(afterReading(qs, 'ga.quant', 'a1', () => false, false)).toEqual(['l1', 'l3', 'l4'])
    expect(afterReading(qs, 'ga.quant', 'a1', (id) => id === 'l1', false)).toEqual(['l3', 'l4', 'l5'])
  })
  test('levels first, then recent papers easy to hard, old papers last', () => expect(inPathOrder(bank).map((x) => x.id)).toEqual(['l1a', 'l1b', 'l2', 'l3', 'p2', 'p1', 'old']))
  test('one set is next, an empty level is locked, nothing else is', () => {
    const sets = buildPath(bank, (x) => x.id.startsWith('l1'))
    expect(sets.map((s) => [s.key, s.state])).toEqual([['L1', 'done'], ['L2', 'current'], ['L3', 'avail'], ['L4', 'locked'], ['L5', 'locked'], ['P1', 'avail']])
    expect(sets[0].title).toBe('Level 1: Concept check')
  })
  test('a session takes the unsolved ones and is topped up', () => {
    const many = Array.from({ length: 9 }, (_, i) => q('m' + i, { order_in_topic: i })), by = new Map(many.map((x) => [x.id, x]))
    expect(sessionIds(buildPath(many, () => false)[0], by, () => false)).toHaveLength(6)
    expect(sessionIds(buildPath(many, (x) => x.id !== 'm8')[0], by, (x) => x.id !== 'm8')).toEqual(['m0', 'm1', 'm2', 'm3', 'm8'])
  })
  test('five to practise: unsolved first; to check again: right answers given longest ago', () => {
    const att = new Map(['l1a', 'l1b', 'l2', 'l3', 'p2', 'p1'].map((id, i) => [id, { correct: id !== 'l2', at: `2026-11-0${9 - i}` }]))
    expect(pickFive(bank, att, false)).toEqual(['l2', 'old', 'p1', 'p2', 'l3'])
    expect(pickFive(bank, att, true)).toEqual(['p1', 'p2', 'l3', 'l1b', 'l1a'])
  })
})
