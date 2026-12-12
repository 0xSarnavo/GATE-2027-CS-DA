import { expect, test } from 'bun:test'
import { onScreen } from './on-screen'

/** A clock to move by hand. `run`: seconds pass with the app on screen, read every second like the hook does. */
const setup = () => {
  let t = 0, hidden = false
  const w = onScreen(() => t, () => hidden)
  return { w, run: (s: number) => { for (let i = 0; i < s; i++) { t += 1000; w.read() } }, gap: (s: number) => { t += s * 1000 }, show: (on: boolean) => { hidden = !on; w.read() } }
}
test('a question opened at 22:30 and answered at 07:30 took the minute it was looked at', () => {
  const s = setup(); s.run(40); s.show(false); s.gap(9 * 3600); s.show(true); s.run(20)
  expect(s.w.read()).toBe(60_000)
})
test('a tab in the background that still ticks does not count', () => {
  const s = setup(); s.run(5); s.show(false); s.run(100); s.show(true); s.run(5); expect(s.w.read()).toBe(10_000)
})
test('a laptop that slept without telling the page does not count either', () => {
  const s = setup(); s.run(5); s.gap(3600); s.run(5); expect(s.w.read()).toBe(9_000) // the second it woke up in is lost too
})
test('a test takes whole seconds per question and loses none between them', () => {
  const s = setup(); let t = 0
  const w = onScreen(() => t, () => false); t = 1600; expect(w.take()).toBe(1); t = 3200; expect(w.take()).toBe(2); t = 3900; w.restart(); t = 4900; expect(w.take()).toBe(1)
  expect(s.w.take()).toBe(0)
})
