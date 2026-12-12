/**
 * Coming back after a gap. Today then opens with one small thing to do instead of a full day of tasks.
 * Everything here is pure, so it can be tested without a browser. Screen: RestartScreen.tsx.
 */
import type { Paper, Weightage } from '../../marks'
import { SPAN, marks } from '../../marks'
import type { Task, Topic } from '../../types'
import { dayDiff } from '../../util'

const GAP_DAYS = 7
/** The last study day for which the screen was dealt with, or 'none'. It comes back only after a new gap. */
export const SEEN = 'gate.restart.seen'

/** The latest day with study time or with an answered question. null: nothing yet. */
export function lastStudy(heatmap: { date: string; study_minutes: number }[], topics: Topic[]): string | null {
  const days = [...heatmap.filter((d) => d.study_minutes > 0).map((d) => d.date), ...topics.map((t) => t.progress?.last_studied_on ?? '')]
  return days.reduce((a, b) => (b > a ? b : a), '') || null
}
/** `planStart`: first day of the plan. With no study at all, a plan that starts today is a new install, not a return. */
export function isRestart({ day, last, planStart, seen }: { day: string; last: string | null; planStart?: string; seen: string | null }): boolean {
  if (seen === (last ?? 'none')) return false
  return last ? dayDiff(last, day) >= GAP_DAYS : !!planStart && planStart < day
}

const n = (k: number, one: string, more = one + 's') => `${k} ${k === 1 ? one : more}`
/** Days to the exam, in whole weeks where that says more. Empty once the exam is over. */
export function countdown(days: number): string {
  if (days < 0) return ''
  if (days === 0) return 'The exam is today.'
  const w = Math.floor(days / 7), r = days % 7
  return !w ? `${n(days, 'day')} to the exam.` : !r ? `It is exactly ${n(w, 'week')} to the exam.` : `${days} days to the exam. That is ${n(w, 'week')} and ${n(r, 'day')}.`
}
/** The short form under the date on Today. */
export const toExam = (days: number) => (days < 0 ? '' : days === 0 ? 'Exam day' : days < 14 ? `${n(days, 'day')} to the exam` : `${Math.floor(days / 7)} weeks to the exam`)

/** What the first five minutes are, and why this chapter. `concept`: there is an idea to read before the questions. */
export function offer(ch: Topic, paper: Paper, w: Weightage, concept: boolean): string {
  const m = marks(ch, paper, w), worth = m < 1 ? 'under 1 mark' : `about ${n(Math.round(m), 'mark')}`
  const every = (w[paper]?.chapters[ch.id]?.years ?? 0) >= SPAN[paper]
  return `${concept ? 'One short idea and a few questions' : '5 questions'} from ${ch.name}. That chapter is ${worth} ${every ? 'in every paper' : 'a paper'}.`
}
/** What is still there from before. Parts that are zero are left out. */
export function saved(answers: number, concepts: number, cards: number): string {
  const parts = [answers && n(answers, 'answer'), concepts && `${n(concepts, 'concept')} read`, cards && `${n(cards, 'card')} waiting`].filter(Boolean)
  return `Everything from before is saved${parts.length ? ': ' + parts.join(', ') : ''}.`
}

// ---------- the pile-up: tasks the server moved here from earlier days ----------
/** A task as GET /plan returns it. `updated_at` is the server's clock at its last change. */
export type RawTask = Record<string, any> & { id: string; date: string; title: string; type: string; status: string; carried_over_from?: string | null; updated_at: string }
type Moved = Pick<Task, 'status' | 'type' | 'date' | 'carried_over_from' | 'fixed' | 'done_minutes'>
/** Open and moved here, and nothing else: what is begun, finished or fixed stays, and so do mock tests, which are few and cannot be made up for. */
export const inPile = (t: Moved | RawTask, day: string) => t.status === 'todo' && t.date >= day && !!t.carried_over_from && !t.fixed && !t.done_minutes && t.type !== 'mock' && t.type !== 'gym'

/** One clear-out as this device remembers it: the tasks it put aside, and the server's clock when that was done (none while its answer has not come back). */
export interface ClearOut { id: string; on: string; tasks: string[]; at?: string }
const UNDO_DAYS = 7
export const fresh = (c: ClearOut, day: string) => dayDiff(c.on, day) < UNDO_DAYS
/** The newest clear-out that can be undone, with its tasks that are still as it left them. Put back, finished or changed since: those are the user's own. */
export function putAside<T extends { id: string; status: string; updated_at?: string }>(list: ClearOut[], tasks: T[], day: string): (ClearOut & { left: T[] }) | null {
  for (const c of list.filter((x) => fresh(x, day))) {
    const own = new Set(c.tasks), left = tasks.filter((t) => own.has(t.id) && t.status === 'skipped' && !(c.at && (t.updated_at ?? '') > c.at))
    if (left.length) return { ...c, left }
  }
  return null
}
