import { expect, test } from 'bun:test'
import { changes, toForm } from './checkin'

test('a day without a check-in opens empty, and saving it untouched sends nothing', () => {
  const f = toForm({ auto_minutes: { algo: 20 }, manual_minutes: {} })
  expect(f).toMatchObject({ sleep_hours: null, mood: null, energy: null, notes: '', gym_done: false, study_minutes: {} })
  expect(changes(f, { ...f })).toBeNull()
})
test('only what was touched is sent', () => {
  const was = toForm({ gym_done: 1, sleep_hours: 6.5, notes: 'x', manual_minutes: { algo: 30, dm: 15 } })
  expect(changes(was, { ...was, mood: 4 })).toEqual({ mood: 4 })
  expect(changes(was, { ...was, gym_done: false, sleep_hours: null, notes: '' })).toEqual({ gym_done: false, sleep_hours: null, notes: '' })
  expect(changes(was, { ...was, study_minutes: { algo: 45, prob: 30 } })).toEqual({ study_minutes: { algo: 45, dm: 0, prob: 30 } })
})
