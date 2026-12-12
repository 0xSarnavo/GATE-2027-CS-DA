import { describe, expect, test } from 'bun:test'
import type { Task } from '../../types'
import { splitDay } from './day'

const t = (id: string, time_block: string | null, o: Partial<Task> = {}): Task => ({ id, title: id, date: '2030-03-20', type: 'study', est_minutes: 30, priority: 2, status: 'todo', time_block, ...o })
const ids = (ts: Task[]) => ts.map((x) => x.id)
const on = (id: string, time_block: string | null, o: Partial<Task> = {}) => t(id, time_block, { topic_id: 'algo.sort', ...o })
const DAY = [on('check', null, { sort: -9 }), on('b', '11:45-13:15'), on('a', '07:15-07:45'), on('c', '14:00-15:30', { topic_id: null, target_topic_id: 'ga.quant' }), t('Gym', '17:00-19:00', { type: 'gym' }), t('Job hunt: x', '08:00-09:00', { type: 'job' })]
const at = (h: number, m = 0) => h * 60 + m
describe('a day on Today', () => {
  test('the running block leads; what has passed is never under later', () => {
    const d = splitDay(DAY, at(12))
    expect([d.focus!.task.id, d.focus!.line]).toEqual(['b', 'Now, 11:45 to 13:15'])
    expect(ids(d.later)).toEqual(['c', 'check']); expect(ids(d.earlier)).toEqual(['a']); expect(d.gym!.id).toBe('Gym')
  })
  test('between blocks: the first one whose time has not ended, never one from before', () => {
    expect(splitDay(DAY, at(6)).focus!.line).toBe('Next, 07:15 to 07:45')
    expect(splitDay(DAY, at(13, 15)).focus).toMatchObject({ task: { id: 'c' }, line: 'Next, 14:00 to 15:30' })
    expect(splitDay(DAY, at(23)).focus).toMatchObject({ task: { id: 'check' }, line: '' }); expect(ids(splitDay(DAY, at(23)).earlier)).toEqual(['a', 'b', 'c'])
    expect(splitDay([on('a', '07:15-07:45')], at(9)).focus).toBeNull()
    expect(ids(splitDay(DAY, -1).earlier)).toEqual([]) // another day: no time has passed
  })
  test('only a task with a chapter leads; the others keep their time and their place', () => {
    const d = splitDay([t('errors', '11:00-13:00', { type: 'revision' }), t('sweep', null), on('b', '20:00-21:00')], at(12))
    expect(d.focus).toMatchObject({ task: { id: 'b' }, line: 'Next, 20:00 to 21:00' }); expect(ids(d.later)).toEqual(['errors', 'sweep'])
    const none = splitDay([t('errors', '11:00-13:00'), t('sweep', null)], at(12)); expect(none.focus).toBeNull(); expect(ids(none.later)).toEqual(['errors', 'sweep'])
    expect(splitDay([on('cards', '11:00-13:00')], at(12), () => true).focus).toBeNull() // a chapter, but nothing behind it
  })
  test('finished and put aside tasks leave the list', () => {
    const d = splitDay([t('a', '07:15-07:45', { status: 'done' }), t('b', null, { status: 'skipped' }), t('c', null, { status: 'moved' })], at(9))
    expect(d.focus).toBeNull(); expect(ids(d.closed)).toEqual(['a', 'b'])
  })
  test('many moved tasks go into one row, a few stay in the day', () => {
    const moved = (k: number) => Array.from({ length: k }, (_, i) => t('m' + i, '07:00-08:00', { carried_over_from: 'x' }))
    expect(splitDay([...DAY, ...moved(3)], at(6)).pile).toEqual([])
    const d = splitDay([...DAY, ...moved(40)], at(6))
    expect([d.pile.length, d.focus!.task.id, ids(d.later)]).toEqual([40, 'a', ['b', 'c', 'check']])
  })
})
