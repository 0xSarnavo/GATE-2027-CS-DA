import { useEffect, useState } from 'preact/hooks'

const ASLEEP = 5000
/**
 * A stopwatch that only runs while the app is on screen. It has to be read at least once a second: a longer gap means that the page stood still,
 * because the phone was locked or the laptop asleep, and does not count. `now` and `hidden` are there for the tests.
 */
export function onScreen(now = () => Date.now(), hidden = () => document.hidden) {
  let last = now(), off = hidden(), ms = 0
  /** Milliseconds so far. */
  const read = () => { const t = now(), d = t - last; if (!off && d > 0 && d < ASLEEP) ms += d; last = t; off = hidden(); return ms }
  return { read, /** Whole seconds since the last time; what is left over goes to the next. */ take: () => { const s = Math.floor(read() / 1000); ms -= s * 1000; return s }, restart: () => { read(); ms = 0 } }
}
/** One stopwatch for as long as the component is there. */
export function useOnScreen() {
  const [w] = useState(() => onScreen())
  useEffect(() => {
    const i = setInterval(w.read, 1000); document.addEventListener('visibilitychange', w.read); addEventListener('pagehide', w.read)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', w.read); removeEventListener('pagehide', w.read) }
  }, [])
  return w
}
