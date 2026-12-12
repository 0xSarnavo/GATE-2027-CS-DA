import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { TaskRow, type TaskActions } from '../../tasks'
import type { Task } from '../../types'
import { Icon } from '../../ui'

const Down = () => <span class="tdy-down" aria-hidden="true"><Icon.chev size={16} /></span>
interface Opener { n?: number; name: ComponentChildren; meta?: ComponentChildren; time?: ComponentChildren; flat?: boolean; onClick: () => void; open?: boolean }
/** A row that opens something in place: its chevron points down, and up once it is open. */
export const Opener = ({ n, name, meta, time, flat, onClick, open }: Opener) => (
  <button type="button" class={flat ? 'k-row flat' : 'k-row'} aria-expanded={open} onClick={onClick}>
    {!flat && <span class="k-g">{n ? <span class="k-n">{n}</span> : time}</span>}
    <span class="k-b"><b>{name}</b>{meta && <span class="k-meta">{meta}</span>}</span><span class="k-r"><Down /></span>
  </button>
)

type Empty = (t: Task) => string | undefined
/** Tasks, the first few and then a row for the rest. `what` names the rest ("more for today"), counted; without it they come 20 at a time. */
export function Tasks({ tasks, act, first = 20, what, label, empty }: { tasks: Task[]; act: TaskActions; first?: number; what?: string; label?: boolean; /** Why a task has nothing to open right now. */ empty?: Empty }) {
  const [n, setN] = useState(first), rest = tasks.length - n
  // a row that only hides one task is not worth a tap
  return <>
    {tasks.length > 0 && <ul class="tsks">{(rest > 1 ? tasks.slice(0, n) : tasks).map((t) => <TaskRow key={t.id} t={t} act={act} label={label} empty={empty?.(t)} />)}</ul>}
    {rest > 1 && <div class="tdy-more"><Opener n={what ? rest : undefined} name={what ?? 'Show more'} onClick={() => setN(what ? tasks.length : n + 20)} /></div>}
  </>
}

/** A row that opens its tasks in place. */
export function More({ n, show = !!n, name, meta, tasks, act, end, empty }: { n?: number; show?: boolean; name: string; meta?: string; tasks: Task[]; act: TaskActions; end?: ComponentChildren; empty?: Empty }) {
  const [open, setOpen] = useState(false)
  if (!show) return null
  return <div class={open ? 'tdy-more open' : 'tdy-more'}><Opener n={n} name={name} meta={meta} open={open} onClick={() => setOpen(!open)} />{open && <><Tasks tasks={tasks} act={act} empty={empty} />{end}</>}</div>
}
