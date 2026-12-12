import { useState } from 'preact/hooks'
import { addTask, isQueued } from '../../api'
import { dur, plannedMin, studyTasks, Title, TYPE_LABEL, type TaskActions } from '../../tasks'
import type { Day, Task } from '../../types'
import { Field, Sheet, toast } from '../../ui'
import { fmtDate } from '../../util'
import { moduleEnabled } from '../index'
import { byTime, studied } from './calendar-lib'
import { splitDay } from './day'
import { More, Tasks } from './TaskList'

export const short = (d: string) => fmtDate(d, { day: 'numeric', month: 'short' })
/** "7 to 13 Dec", or "28 Dec to 3 Jan" */
export const span = (a: string, b: string) => `${a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) : short(a)} to ${short(b)}`
export const sentence = (...s: (string | false | null | undefined)[]) => { const t = s.filter(Boolean).join(', '); return t && t[0].toUpperCase() + t.slice(1) }
const KIND: Record<string, string> = { mock: 'mock test day', light: 'light day', off: 'day off', travel: 'travel day' }
/** What a day says in a list: how much is planned and done, then what kind of day it is, and a warning when it holds more than fits. */
export function dayText(d: Day, t0: string, exam?: string) {
  const planned = plannedMin(studyTasks(d.tasks)), done = studied(d), cap = d.available_minutes ?? 0
  return {
    empty: !planned && !done, name: sentence(planned > 0 ? `${dur(planned)} planned` : !done && 'nothing planned', done > 0 && `${dur(done)} done`),
    meta: sentence(d.date === t0 && 'today', d.date === exam && 'exam day', d.day_kind && KIND[d.day_kind]),
    over: d.date >= t0 && cap > 0 && planned > cap * 1.15 && `More than the ${dur(cap)} you have`,
  }
}
/** "Mon" over "7", for the gutter of a list of days. */
export const DayMark = ({ date }: { date: string }) => <span class="pln-d">{fmtDate(date, { weekday: 'short' })}<span>{+date.slice(8)}</span></span>

/** The tasks that were put aside, when there is more than one: together they are one line. */
export const folded = (ts: Task[]) => { const aside = ts.filter((t) => t.status === 'skipped'); return aside.length > 1 ? aside : [] }
/** The tasks of one day, with a way to add one. Moved tasks, when there are many, and the ones put aside wait behind one row each. */
export function DayTasks({ date, d, act, after }: { date: string; d?: Day; act: TaskActions; after: () => void }) {
  const [adding, setAdding] = useState(false)
  const tasks = byTime((d?.tasks ?? []).filter((t) => t.type !== 'job')), { pile } = splitDay(tasks, -1), aside = folded(tasks)
  return <>
    {d?.note && <p class="k-pad k-meta pln-note"><Title s={d.note} /></p>}
    <Tasks tasks={tasks.filter((t) => !pile.includes(t) && !aside.includes(t))} act={act} label />
    <More show={pile.length > 0} name="Tasks from earlier days" meta="Moved here by the plan" tasks={pile} act={act} />
    <More show={aside.length > 0} name="Tasks put aside" tasks={aside} act={act} />
    <p class="k-pad pln-add"><button type="button" class="k-txt" aria-haspopup="dialog" onClick={() => setAdding(true)}>Add a task</button></p>
    {adding && <AddTask date={date} onClose={() => setAdding(false)} after={after} />}
  </>
}

function AddTask({ date, onClose, after }: { date: string; onClose: () => void; after: () => void }) {
  const [title, setTitle] = useState(''), [type, setType] = useState('study'), [m, setM] = useState('45'), [busy, setBusy] = useState(false)
  const types = Object.entries(TYPE_LABEL).filter(([k]) => k !== 'mock' || moduleEnabled('practice'))
  const save = async () => {
    setBusy(true)
    try { const r = await addTask({ date, title: title.trim(), type, est_minutes: Math.round(+m) || 30, priority: 2 }); toast(isQueued(r) ? 'Saved offline, will sync' : 'Task added'); onClose(); after() } catch (e: any) { toast(e.message); setBusy(false) }
  }
  return (
    <Sheet title={`Add a task, ${fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}`} onClose={onClose}>
      <form class="pln-form" onSubmit={(e) => { e.preventDefault(); if (title.trim() && !busy) void save() }}>
        <Field label="What"><input type="text" value={title} autoFocus onInput={(e) => setTitle((e.target as HTMLInputElement).value)} /></Field>
        <div class="two">
          <Field label="Kind"><select value={type} onChange={(e) => setType((e.target as HTMLSelectElement).value)}>{types.map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
          <Field label="Minutes"><input type="number" inputMode="numeric" min="5" value={m} onInput={(e) => setM((e.target as HTMLInputElement).value)} /></Field>
        </div>
        <button class="btn primary block" disabled={!title.trim() || busy}>Add task</button>
      </form>
    </Sheet>
  )
}
