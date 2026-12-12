import { useState } from 'preact/hooks'
import { isQueued, setCapacity, undoRevision } from '../../api'
import { Sheet, Stepper, toast } from '../../ui'

/** "Time available today", opened from Plan and with today?sheet=time. `init` in minutes. */
export function Capacity({ date, init, onClose, after }: { date: string; init: number; onClose: () => void; after: () => void }) {
  const [h, setH] = useState(Math.round(init / 30) / 2), [busy, setBusy] = useState(false)
  const apply = async () => {
    setBusy(true)
    try {
      const r: any = await setCapacity(date, Math.round(h * 60)), n = r?.changes?.length ?? 0
      if (isQueued(r)) toast('Saved offline, will sync')
      else toast(n ? `${n} task${n === 1 ? '' : 's'} changed` : 'Saved. No task had to change.', r?.revision_id ? { label: 'Undo', run: () => undoRevision(r.revision_id).then(after).catch((e: any) => toast(e.message)) } : undefined)
      onClose(); after()
    } catch (e: any) { toast(e.message); setBusy(false) }
  }
  return (
    <Sheet title="Time available today" onClose={onClose}>
      <p class="tdy-p">With less time, the least important tasks move to later days. With more time, some come forward.</p>
      <div class="cap-pick"><Stepper value={h} onChange={setH} step={0.5} min={0} max={14} suffix=" h" /></div>
      <button type="button" class="btn primary block" disabled={busy} onClick={apply}>{busy ? 'Updating...' : "Update today's plan"}</button>
    </Sheet>
  )
}
