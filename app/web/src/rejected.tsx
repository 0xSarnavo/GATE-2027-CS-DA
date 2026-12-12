import { useEffect, useState } from 'preact/hooks'
import { flush } from './api'
import { Row } from './kit'
import { discard, putBack, rejected, retryFailed, setSync, syncState, useSync, waiting, type OutboxItem } from './store'
import { Sheet, toast } from './ui'
import { fmtDate, today } from './util'

const WHAT: [RegExp, string][] = [
  [/^POST \/plan\/tasks\/.+\/complete$/, 'A task you marked done'], [/^PATCH \/plan\/tasks\//, 'A change to a task'], [/^POST \/plan\/tasks$/, 'A new task'], [/ \/plan\/weeks\//, 'Your weekly goals'],
  [/ \/plan\/days\//, 'The time you have on a day'], [/ \/plan\/active-time$/, 'Study time'], [/^POST \/attempts$/, 'An answer to a question'], [/^PATCH \/attempts\//, 'Why an answer was wrong'],
  [/^POST \/mistakes\//, 'A mistake you redid'], [/^POST \/cards\/.+\/review$/, 'A card you rated'], [/^POST \/cards$/, 'A new card'], [/ \/checkins\//, 'A check-in'], [/ \/topics\/.+\/note$/, 'A chapter note'],
  [/ \/concepts\//, 'A concept you read'], [/ \/bookmarks\//, 'A saved question'], [/ \/doubts/, 'A doubt'], [/ \/readiness\//, 'A readiness check'], [/ \/drills\//, 'A drill'], [/ \/games\//, 'A game score'],
  [/ \/mocks/, 'A mock score'], [/ \/settings$/, 'A setting'], [/ \/videos\//, 'Where you stopped in a video'],
]
const what = (it: OutboxItem) => WHAT.find(([re]) => re.test(`${it.method} ${it.path}`))?.[1] ?? 'A change'
/** Text the user wrote: it is nowhere else, so it is shown before it can be discarded. */
const text = (it: OutboxItem) => { const b = (it.body ?? {}) as Record<string, any>, t = it.path.startsWith('/plan/tasks') ? b.title ?? b.tasks?.map((x: any) => x.title).join('\n') : b.body ?? b.note ?? b.notes ?? b.front; return typeof t === 'string' ? t : '' }
const why = (failed = '') => { const [code, ...rest] = failed.split(': '); return code === '404' ? 'It is not there any more.' : code === '409' ? 'It was already done or changed somewhere else.' : `The server said: ${rest.join(': ') || failed}.`.replace(/\.\.$/, '.') }

/** Behind the pill in the bar: the saves the server turned down, to try again or to discard. Nothing else waits for them. */
export function Rejected() {
  const s = useSync(), [items, setItems] = useState<OutboxItem[]>([]), [busy, setBusy] = useState(false)
  useEffect(() => { if (s.asking && !busy) rejected().then(setItems).catch(() => setItems([])) }, [s.asking, s.failed, busy])
  const close = () => setSync({ asking: false })
  useEffect(() => { if (s.asking && !s.failed && !busy) close() }, [s.asking, s.failed, busy])
  if (!s.asking || !items.length) return null
  const one = items.length === 1
  const again = async () => {
    setBusy(true)
    try { await retryFailed(); await flush(); toast(syncState().failed ? 'The server still does not take it' : waiting() ? 'You may be offline. It is sent when you are connected.' : 'Saved') } catch (e) { toast(String(e)) }
    setBusy(false)
  }
  const drop = async (ids: string[]) => {
    try { const gone = await discard(ids); toast('Discarded', { label: 'Undo', run: () => void putBack(gone) }) } catch (e) { toast(String(e)) }
  }
  return (
    <Sheet title={one ? 'This change was not saved' : 'These changes were not saved'} onClose={close}>
      <p class="rj-p">The server did not take {one ? 'it' : 'them'}. {one ? 'It stays' : 'They stay'} on this device until you try again or discard {one ? 'it' : 'them'}. Everything else is saved.</p>
      <div class="rj">{items.map((it) => <Row key={it.id} flat name={what(it)} meta={<>{fmtDate(today(new Date(it.ts)), { day: 'numeric', month: 'short' })}. {why(it.failed)}{text(it) && <span class="rj-t">{text(it)}</span>}</>}
        control={<button type="button" class="k-txt" aria-label={`Discard: ${what(it)}`} disabled={busy} onClick={() => void drop([it.id])}>Discard</button>} />)}</div>
      <div class="rj-do"><button type="button" class="btn primary block" disabled={busy || s.offline} onClick={again}>{busy ? 'Trying...' : 'Try again'}</button>
        {!one && <button type="button" class="btn block" disabled={busy} onClick={() => void drop(items.map((x) => x.id))}>Discard all</button>}</div>
      {s.offline && <p class="k-meta">Connect to try again.</p>}
    </Sheet>
  )
}
