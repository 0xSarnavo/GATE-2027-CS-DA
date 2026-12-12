import { useState } from 'preact/hooks'
import { clearPileUp, undoClearOut } from '../../api'
import { useSync } from '../../store'
import { cantStart } from '../../tasks'
import { Sheet, toast } from '../../ui'

/** Puts the tasks of a clear-out back. `after` reloads the screen. */
export const bringBack = (id: string, after: () => void) => undoClearOut(id).then(() => { toast('The tasks are back'); after() }).catch((e) => cantStart(e, 'You may be offline. Connect to bring them back.'))

/** The one way to take moved tasks out of the plan. Nothing happens before the button in here is tapped. */
export function PileSheet({ onClose, after }: { onClose: () => void; after: () => void }) {
  const { offline } = useSync()
  const [busy, setBusy] = useState(false)
  const clear = async () => {
    setBusy(true)
    try {
      const id = await clearPileUp()
      onClose(); after()
      toast(id ? 'Old tasks cleared' : 'There is nothing to clear', id ? { label: 'Undo', run: () => void bringBack(id, after) } : undefined, 8000)
    } catch (e) { setBusy(false); cantStart(e, 'You may be offline. Connect to clear them.') }
  }
  return (
    <Sheet title="Clear old tasks" onClose={onClose}>
      <p class="tdy-p">This puts aside the tasks that were moved here from earlier days. Mock tests, what you have begun, the rest of your plan, your answers, cards and notes are not touched. You can undo it in Plan for 7 days.</p>
      {offline && <p class="k-meta tdy-p">Connect to clear them.</p>}
      <button type="button" class="btn primary block" disabled={busy || offline} onClick={clear}>{busy ? 'Clearing...' : 'Clear them'}</button>
    </Sheet>
  )
}
