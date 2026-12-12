import { describe, expect, test } from 'bun:test'
import type { Weightage } from '../../marks'
import type { Topic } from '../../types'
import { countdown, inPile, isRestart, lastStudy, offer, putAside, saved, toExam, type RawTask } from './restart'

const topic = (id: string, on: string | null = null): Topic => ({ id, name: 'Sorting', parent_id: 'x', scope: 'shared', progress: { last_studied_on: on } })
describe('when the restart screen opens', () => {
  const day = '2030-03-20', planStart = '2030-01-01'
  test('the last study day comes from study time or from answers, whichever is later', () => {
    const heat = [{ date: '2030-03-01', study_minutes: 20 }, { date: '2030-03-04', study_minutes: 0 }]
    expect(lastStudy(heat, [topic('a')])).toBe('2030-03-01')
    expect(lastStudy(heat, [topic('a', '2030-03-03'), topic('b', '2030-02-01')])).toBe('2030-03-03')
    expect(lastStudy([{ date: '2030-03-04', study_minutes: 0 }], [topic('a')])).toBeNull()
  })
  test('after 7 days without study, once per gap', () => {
    expect(isRestart({ day, last: '2030-03-14', seen: null })).toBe(false)
    expect(isRestart({ day, last: '2030-03-13', seen: null })).toBe(true)
    expect(isRestart({ day, last: '2030-03-13', seen: '2030-03-13' })).toBe(false)
    expect(isRestart({ day, last: '2030-03-13', seen: '2030-02-01' })).toBe(true)
  })
  test('with no study at all, once, and only when the plan began before today', () => {
    expect(isRestart({ day, last: null, planStart, seen: null })).toBe(true)
    expect(isRestart({ day, last: null, planStart, seen: 'none' })).toBe(false)
    expect(isRestart({ day, last: null, planStart: day, seen: null })).toBe(false)
    expect(isRestart({ day, last: null, seen: null })).toBe(false)
    expect(isRestart({ day, last: '2030-03-01', planStart, seen: 'none' })).toBe(true) // studied since, then stopped again
  })
})
describe('words', () => {
  test('days to the exam', () => {
    expect([56, 7, 45, 8, 6, 1, 0, -1].map(countdown)).toEqual(['It is exactly 8 weeks to the exam.', 'It is exactly 1 week to the exam.', '45 days to the exam. That is 6 weeks and 3 days.',
      '8 days to the exam. That is 1 week and 1 day.', '6 days to the exam.', '1 day to the exam.', 'The exam is today.', ''])
    expect([56, 20, 14, 13, 1, 0, -3].map(toExam)).toEqual(['8 weeks to the exam', '2 weeks to the exam', '2 weeks to the exam', '13 days to the exam', '1 day to the exam', 'Exam day', ''])
  })
  test('the offer says what and why', () => {
    const w = { CS: { n_papers: 1, subjects: {}, chapters: { a: { avg_marks: 6.7, questions: 9, years: 10 }, b: { avg_marks: .6, questions: 1, years: 4 }, c: { avg_marks: 1.2, questions: 1, years: 9 } } }, DA: null } as Weightage
    expect(offer(topic('a'), 'CS', w, true)).toBe('One short idea and a few questions from Sorting. That chapter is about 7 marks in every paper.')
    expect(offer(topic('b'), 'CS', w, false)).toBe('5 questions from Sorting. That chapter is under 1 mark a paper.')
    expect(offer(topic('c'), 'CS', w, true)).toContain('about 1 mark a paper.')
  })
  test('what is saved, without zeros', () => {
    expect(saved(0, 1, 10)).toBe('Everything from before is saved: 1 concept read, 10 cards waiting.')
    expect(saved(1, 0, 1)).toBe('Everything from before is saved: 1 answer, 1 card waiting.')
    expect(saved(0, 0, 0)).toBe('Everything from before is saved.')
  })
})
describe('clearing the pile-up', () => {
  const day = '2030-03-20', noon = '2030-03-20T12:00:00.000Z'
  const t = (id: string, o: Partial<RawTask> = {}): RawTask => ({ id, date: '2030-03-22', title: id, type: 'study', status: 'todo', fixed: 0, done_minutes: 0, carried_over_from: 'x', updated_at: '2030-03-20T11:00:00.000Z', ...o })
  test('only open moved tasks from today on: never a mock, gym, fixed, finished or begun one', () => {
    const tasks = [t('moved'), t('own', { carried_over_from: null }), t('mock', { type: 'mock' }), t('gym', { type: 'gym' }), t('fixed', { fixed: 1 }), t('done', { status: 'done' }), t('doing', { status: 'doing' }), t('begun', { done_minutes: 10 }), t('past', { date: '2030-03-10' })]
    expect(tasks.filter((x) => inPile(x, day)).map((x) => x.id)).toEqual(['moved'])
  })
  test('what Undo brings back: only what is still as the clear-out left it', () => {
    const c = { id: 'c', on: day, tasks: ['a', 'b', 'c', 'd'], at: noon }, s = { status: 'skipped', updated_at: noon }
    const tasks = [t('a', s), t('b', { status: 'done', updated_at: noon }), t('c', { status: 'skipped', updated_at: '2030-03-20T12:00:01.000Z' }), t('d'), t('e', s)]
    expect(putAside([c], tasks, day)?.left.map((x) => x.id)).toEqual(['a'])
    expect(putAside([c], tasks, '2030-03-26')?.left).toHaveLength(1); expect(putAside([c], tasks, '2030-03-27')).toBeNull()
  })
  test('a try that never arrived does not hide the clear-out before it', () => {
    const tasks = [t('a'), t('b', { status: 'skipped' })]
    expect(putAside([{ id: 'new', on: day, tasks: ['a'] }, { id: 'old', on: day, tasks: ['b'], at: noon }], tasks, day)).toMatchObject({ id: 'old', left: [{ id: 'b' }] })
    expect(putAside([{ id: 'new', on: day, tasks: ['b'] }], tasks, day)?.id).toBe('new') // no answer came back, but the task says it arrived
  })
})
