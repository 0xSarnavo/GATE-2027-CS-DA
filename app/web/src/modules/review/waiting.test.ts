import { expect, test } from 'bun:test'
import type { Topic } from '../../types'
import { begun } from './waiting'

const ch = (id: string, done = 0, on: string | null = null): Topic => ({ id, name: id, parent_id: id.split('.')[0], scope: 'shared', progress: { questions_done: done, last_studied_on: on } })
const topics = [{ ...ch('ga', 9, '2026-12-12'), parent_id: null }, ch('ga.quant', 3, '2026-12-10'), ch('ga.verbal'), ch('algo.sort', 1, '2026-12-12'), ch('algo.dp', 0, '2026-12-11'), ch('db.er')]
test('chapters with an answer or a concept read, the latest studied first', () => {
  expect(begun(topics, new Map([['db.er/c1', 'got_it'], ['ga.quant/a1', 'got_it'], ['ga.verbal/v1', 'learning']])).map((t) => t.id)).toEqual(['algo.sort', 'ga.quant', 'db.er'])
})
test('before the first evening there are none', () => { expect(begun(topics.map((t) => ch(t.id)), new Map())).toEqual([]) })
