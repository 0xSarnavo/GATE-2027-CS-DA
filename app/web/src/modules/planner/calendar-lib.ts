import type { Day, Task } from '../../types'
// same rules as tasks.tsx (kept here so this file has no JSX imports and can be unit tested)
const NON_STUDY = new Set(['job', 'gym', 'checkin'])
const studyTasks = (ts: Task[]) => ts.filter((t) => !t.fixed && !NON_STUDY.has(t.type))
const plannedMin = (ts: Task[]) => ts.filter((t) => t.status !== 'skipped' && t.status !== 'moved').reduce((s, t) => s + (t.est_minutes || 0), 0)
const doneMin = (ts: Task[]) => ts.reduce((s, t) => s + (t.status === 'done' ? t.done_minutes || t.est_minutes || 0 : t.done_minutes || 0), 0)

/** Month keys the calendar can show. */
export const MONTH_KEYS = ['2026-10', '2026-11', '2026-12', '2027-01', '2027-02']
export const monthLabel = (ym: string) => new Date(ym + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const clampMonth = (ym: string) => (ym < MONTH_KEYS[0] ? MONTH_KEYS[0] : ym > MONTH_KEYS.at(-1)! ? MONTH_KEYS.at(-1)! : ym)

/** Cells for one month, Monday first. `null` pads the first and last week. */
export function monthGrid(ym: string): (string | null)[] {
  const [y, m] = ym.split('-').map(Number)
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const cells: (string | null)[] = Array(lead).fill(null)
  for (let d = 1; d <= n; d++) cells.push(`${ym}-${String(d).padStart(2, '0')}`)
  while (cells.length % 7) cells.push(null)
  return cells
}

const startOf = (t: Task) => (t.time_block && /^\d\d:\d\d/.test(t.time_block) ? t.time_block.slice(0, 5) : '99:99')
export const byTime = (ts: Task[]) => [...ts].sort((a, b) => startOf(a).localeCompare(startOf(b)) || (a.sort ?? 0) - (b.sort ?? 0))

/** Apply an optimistic task edit, including a date move, to the visible plan. null takes the task out, a whole task that is not there is put back. */
export function updateTaskInDays(days: Day[], id: string, patch: Partial<Task> | null): Day[] {
  const task = days.flatMap((d) => d.tasks).find((t) => t.id === id)
  const next = patch && (task || patch.title) ? { ...task, ...patch } as Task : null
  return !task && !next ? days : days.map((d) => ({ ...d, tasks: [...d.tasks.filter((t) => t.id !== id), ...(next && d.date === next.date ? [next] : [])] }))
}

/** Study minutes of a day: what the server counted, or the finished tasks when that is more (not synced yet). */
export const studied = (d: Day & { done_minutes?: number }) => Math.max(d.done_minutes ?? 0, doneMin(studyTasks(d.tasks)))
/** How a day is drawn in the month, in the language of the cells: solid is a study day, half some study, empty nothing. */
export const dayCell = (minutes: number, studyDay: number): 'on' | 'half' | '' => (minutes >= studyDay ? 'on' : minutes > 0 ? 'half' : '')

export function dayStat(d?: Day): { planned: number; done: number; mock: boolean } {
  return d ? { planned: plannedMin(studyTasks(d.tasks)), done: studied(d), mock: d.tasks.some((t) => t.type === 'mock' && t.status !== 'skipped') } : { planned: 0, done: 0, mock: false }
}

/** Group days into the plan's weeks (a day outside every week is dropped). */
export function weeksWithDays<W extends { start_date: string; end_date: string }>(weeks: W[], days: Day[], from: string): { week: W; days: Day[] }[] {
  return weeks.map((week) => ({ week, days: days.filter((d) => d.date >= week.start_date && d.date <= week.end_date && d.date >= from) })).filter((w) => w.days.length)
}

