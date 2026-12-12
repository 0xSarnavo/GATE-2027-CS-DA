/** What Today shows out of a day's tasks. Pure, unit tested. */
import { parseTaskTitle } from '../../../../shared/auto-task'
import type { Task } from '../../types'
import { byTime } from './calendar-lib'

/** From this many moved tasks on they get one row of their own, so the day's plan stays readable. */
const PILE = 6
export const isGymTask = (t: Pick<Task, 'title' | 'type' | 'task_kind'>) => t.task_kind === 'gym' || parseTaskTitle(t.title, t.type).kind === 'gym'
export const isOpenTask = (t: Pick<Task, 'status'>) => t.status === 'todo' || t.status === 'doing'

const min = (hm: string) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5)
/** Start and end in minutes since midnight. */
export const block = (t: Pick<Task, 'time_block'>): [number, number] | null => { const m = /^(\d\d:\d\d)-(\d\d:\d\d)$/.exec(t.time_block ?? ''); return m && [min(m[1]), min(m[2])] }
export const startsAt = (t: Pick<Task, 'time_block'>) => (block(t) ? t.time_block!.slice(0, 5) : undefined)
/** "11:45 to 13:15" */
export const range = (t: Pick<Task, 'time_block'>) => t.time_block!.replace('-', ' to ')

export interface DaySplit {
  /** The one task to do, and only one with a chapter: its block is running, else the first whose time has not ended. Without one the next chapter leads. */
  focus: { task: Task; line: string } | null
  /** Still to come (by time, then the ones without a time), and the ones whose time has passed. */
  later: Task[]; earlier: Task[]
  /** Moved here from earlier days, when there are many of them. */
  pile: Task[]
  /** Finished or put aside today. */
  closed: Task[]
  gym?: Task
}
/** `now` in minutes since midnight, or -1 when the day is not today. `empty`: there is nothing behind this task, so it can't lead. */
export function splitDay(tasks: Task[], now: number, empty: (t: Task) => boolean = () => false): DaySplit {
  const gym = tasks.find(isGymTask), work = byTime(tasks.filter((t) => !isGymTask(t) && t.type !== 'job')), open = work.filter(isOpenTask)
  const moved = open.filter((t) => t.carried_over_from), pile = moved.length >= PILE ? moved : []
  const own = open.filter((t) => !pile.includes(t))
  const ended = (t: Task) => { const b = block(t); return !!b && now >= 0 && b[1] <= now }
  const running = (t: Task) => { const b = block(t); return !!b && b[0] <= now && now < b[1] }
  const lead = own.filter((t) => (t.topic_id || t.target_topic_id) && !ended(t) && !empty(t)), task = lead.find(running) ?? lead[0]
  return {
    focus: task ? { task, line: !block(task) ? '' : running(task) ? `Now, ${range(task)}` : `Next, ${range(task)}` } : null,
    later: own.filter((t) => t !== task && !ended(t)), earlier: own.filter((t) => t !== task && ended(t)), pile,
    closed: work.filter((t) => t.status === 'done' || t.status === 'skipped'), gym,
  }
}
