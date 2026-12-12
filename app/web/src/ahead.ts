/**
 * What was just saved, worked into what is read next. A save that waits for a connection is in no answer and in no cached copy yet. Without this
 * a mistake done offline would be offered again, and a form would start from an older text than the one saved last. Pure; api.ts uses it.
 */
import type { Day, Task } from './types'
import { updateTaskInDays } from './modules/planner/calendar-lib'

export interface Save { method: string; path: string; body?: any }
/** The reads a save changes (paths of GET), and how. Doing it twice gives the same as once, because the answer may already have it. */
interface Effect { on: (path: string) => boolean; edit: (v: any) => any }

const each = (v: any, fn: (items: any[]) => any[]) => (Array.isArray(v) ? fn(v) : Array.isArray(v?.items) ? { ...v, items: fn(v.items) } : v)
const without = (v: any, id: string) => each(v, (items) => items.filter((x) => x.id !== id))

/** As the server does it: minutes of the user's own replace the counted ones, and 0 takes them out again. */
const RANK = ['manual', 'auto', 'attempts'], rank = (x: any) => (RANK.indexOf(x.source) + 4) % 4
function checkin(v: any, { study_minutes: mine = {}, ...fields }: any) {
  const study = [...(v.study_minutes ?? []).filter((x: any) => x.source !== 'manual' || !(x.subject_id in mine)),
    ...Object.entries(mine).filter(([, m]) => +(m as number) > 0).map(([subject_id, minutes]) => ({ subject_id, minutes, source: 'manual' }))]
  const best = new Map<string, any>(); for (const x of study) if (x.minutes > 0 && !(rank(best.get(x.subject_id) ?? {}) < rank(x) && best.has(x.subject_id))) best.set(x.subject_id, x)
  const effective = [...best.values()]
  return { ...v, checkin: { ...v.checkin, date: v.date, ...fields }, study_minutes: study, effective_study_minutes: effective, study_minutes_total: effective.reduce((n, x) => n + x.minutes, 0) }
}
function task(v: any, id: string, p: Partial<Task>) {
  if (Array.isArray(v?.days)) return { ...v, days: updateTaskInDays(v.days as Day[], id, p) }
  if (!v?.day?.tasks) return v
  const tasks = v.day.tasks.map((t: Task) => (t.id === id ? { ...t, ...p } : t))
  return { ...v, day: { ...v.day, tasks } }
}

function effect({ method, path, body }: Save): Effect | null {
  const [, a, b, c, d] = path.split('/').map(decodeURIComponent), plan = (p: string) => p === '/plan/today' || p.startsWith('/plan?')
  const week = (w: any) => (w?.id === c ? { ...w, ...body } : w)
  switch (`${method} ${a}${a === 'plan' ? '/' + b : c ? '/*/' + c : ''}`) {
    case 'PUT topics/*/note': return { on: (p) => p === path, edit: (v) => ({ ...v, body: body.body }) }
    case 'PUT checkins': return { on: (p) => p === path, edit: (v) => v && checkin(v, body) }
    case 'POST mistakes/*/review': return { on: (p) => p.startsWith('/mistakes?due=today'), edit: (v) => without(v, b) }
    case 'POST cards/*/review': return { on: (p) => p.startsWith('/cards/due'), edit: (v) => without(v, b) }
    case 'PATCH plan/weeks': return { on: (p) => plan(p) || p === '/plan/weeks', edit: (v) => each({ ...v, ...(v?.week && { week: week(v.week) }), ...(v?.weeks && { weeks: v.weeks.map(week) }) }, (x) => x.map(week)) }
    case 'PATCH plan/tasks': return { on: plan, edit: (v) => task(v, c, body) }
    case 'POST plan/tasks': return d === 'complete' ? { on: plan, edit: (v) => task(v, c, { status: 'done', auto_done: 0, auto_reason: null, ...(body?.done_minutes && { done_minutes: body.done_minutes }) }) } : null
    default: return null
  }
}
/** Which of these reads the save changes. */
export const concerns = (s: Save, paths: string[]) => { const e = effect(s); return e ? paths.filter(e.on) : [] }
/** `v`, the answer to GET `path`, with these saves in it. */
export function ahead(path: string, v: any, saves: Save[]): any {
  const all = saves.map(effect).filter((e) => e?.on(path))
  if (!all.length) return v
  const out = all.reduce((x, e) => e!.edit(x), v)
  // a task that went to another day is not one of today's
  return path === '/plan/today' && out?.day?.tasks ? { ...out, day: { ...out.day, tasks: out.day.tasks.filter((t: Task) => !t.date || t.date === out.date) } } : out
}
