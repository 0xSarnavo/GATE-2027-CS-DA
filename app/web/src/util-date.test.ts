import { expect, test } from 'bun:test'
import { dayOf, addDays, setToday, today } from './util'

test('server-calibrated today advances across IST midnight', () => {
  const now = new Date()
  const serverDay = addDays(today(now), 3)
  setToday(serverDay)
  expect(today(now)).toBe(serverDay)
  expect(today(new Date(now.getTime() + 864e5))).toBe(addDays(serverDay, 1))
})

test('a moment of the server is shown on its day in India', () => {
  expect(dayOf('2026-12-10T20:00:00.000Z')).toBe('2026-12-11'); expect(dayOf('2026-12-10T18:29:00Z')).toBe('2026-12-10'); expect(dayOf('2026-12-10')).toBe('2026-12-10')
})
