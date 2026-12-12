import { back, backTarget, go, hasHistory } from '../../router'

const READER = /^learn\/[^/]+\.[^/]+\//

/**
 * Continue to `to` without leaving finished concepts behind in the history, so that Close on the next concept lands on the
 * chapter and not on the concept before it. Steps back over readers, then swaps that entry for `to`, or stops when `to` is already there.
 */
export function onward(to: string): void {
  const below = hasHistory() ? backTarget() : ''
  if (below === to) return back()
  if (!READER.test(below)) return go(to, true)
  // the router hears the pop first, so it has settled by the time this runs, and nothing is drawn in between
  addEventListener('popstate', () => onward(to), { once: true })
  back()
}
