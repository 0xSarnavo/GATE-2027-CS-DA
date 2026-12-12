import type { ComponentChildren } from 'preact'
import { useRef, useState } from 'preact/hooks'
import type { Task } from './types'
import { Icon, Sheet, Field, toast } from './ui'
import { completeTask, patchTask, patchCache, isQueued, getConcepts, getConceptProgress } from './api'
import { Box, Move, Row } from './kit'
import { addDays, fmtDate, today, useLongPress } from './util'
import { Md } from './md'
import { go } from './router'
import { isGymTask, startsAt } from './modules/planner/day'
import { parseTaskTitle } from '../../shared/auto-task'

const kindOf = (t: Task) => t.task_kind || parseTaskTitle(t.title, t.type).kind
/** The two lists a task can open that may be empty. */
export const listOf = (t: Task): 'mistakes' | 'cards' | undefined => { const k = kindOf(t); return k === 'mistakes' ? k : k === 'flashcards' || (t.type === 'revision' && k !== 'gym' && k !== 'syllabus') ? 'cards' : undefined }
/** Open the work itself. Title hints cover older seeded rows without topic_id. */
export async function startTask(t: Task) {
  const parsed = parseTaskTitle(t.title, t.type)
  const kind = kindOf(t), topic = t.topic_id || t.target_topic_id || parsed.topic_id
  if (kind === 'gym') return
  if (topic && /^Readiness check:/i.test(t.title)) return go(`learn/readiness/${topic}`)
  if (kind === 'syllabus') return go('syllabus')
  if (listOf(t)) return go(listOf(t) === 'mistakes' ? 'mistakes' : 'cards/review')
  if (kind === 'mock') {
    const setup = /mock equivalent|full mock/i.test(t.title) ? 'mock' :
      /full (?:CS|DA) paper|diagnostic (?:CS|DA)|recent (?:CS|DA) paper/i.test(t.title) ? 'paper' :
      /sectional|diagnostic|timed mixed|set/i.test(t.title) ? 'quick' : 'mock'
    const count = parsed.count && parsed.count >= 5 && parsed.count <= 65 ? `&count=${parsed.count}` : ''
    return go(`test?setup=${setup}${/\bCS\b/i.test(t.title) ? '&paper=CS' : /\bDA\b/i.test(t.title) ? '&paper=DA' : ''}${setup === 'quick' ? count : ''}${/\bGA\b/i.test(t.title) ? '&subject=ga' : ''}`)
  }
  if (kind === 'questions' && topic) {
    const count = parsed.count ?? 10
    if (count >= 5 && count <= 65) {
      const { begin } = await import('./modules/test/Test')
      return begin('quick', { topic_id: topic, easy_to_hard: true, task_preset: true }, count)
    }
    return go(`syllabus/${topic}/questions?mode=free`)
  }
  if (t.type === 'GA' && !topic) return go('syllabus/ga')
  if (kind === 'pyq' && topic) return go(`syllabus/${topic}/questions?mode=free&source=pyq`)
  if (topic) {
    try {
      const [concepts, progress] = await Promise.all([getConcepts(), getConceptProgress()])
      const first = concepts.items.find(c => c.topic_id === topic && progress.get(topic + '/' + c.atom_id) !== 'got_it')
      return go(first ? `learn/${topic}/${first.atom_id}` : `syllabus/${topic}`)
    } catch { return go(`syllabus/${topic}`) }
  }
  return go('syllabus')
}

// ---------- words ----------
export const TYPE_LABEL: Record<string, string> = { study: 'Study', pyq: 'Past-paper practice', revision: 'Revision', mock: 'Mock test', GA: 'General aptitude', gym: 'Gym' }
export const typeLabel = (t: Task) => (t.fixed && t.type === 'study' ? 'Routine' : TYPE_LABEL[t.type] ?? t.type)
/** "45 min", "2 h", "1 h 30 min" */
export const dur = (m: number) => { m = Math.round(m || 0); const h = Math.floor(m / 60), r = m % 60; return [h && `${h} h`, (r || !h) && `${r} min`].filter(Boolean).join(' ') }
/** A title as written in the plan, with its Markdown and math set inline. */
export const Title = ({ s }: { s: string }) => (/[$`*_\\]/.test(s) ? <span class="tsk-t"><Md text={s} /></span> : <>{s}</>)
export const cantStart = (e: any, offline = 'You may be offline. Connect to start this.') => toast(/fetch|network|offline|timeout/i.test(e?.message ?? '') ? offline : e?.message || 'Could not open it. Try again.')
/** The orange action when it has something to fetch first: waits, and says so when it can't. */
export function RunMove({ title, line, run }: { title: ComponentChildren; line?: ComponentChildren; run: () => unknown }) {
  const [busy, setBusy] = useState(false)
  return <Move title={title} line={line} disabled={busy} onClick={() => { setBusy(true); Promise.resolve().then(run).catch((e) => cantStart(e)).finally(() => setBusy(false)) }} />
}

export const plannedMin = (ts: Task[]) => ts.filter((t) => t.status !== 'skipped' && t.status !== 'moved').reduce((s, t) => s + (t.est_minutes || 0), 0)
/** Study-ish minutes only: gym and check-ins are on the day but are not study time. */
export const NON_STUDY = new Set(['job', 'gym', 'checkin'])
export const studyTasks = (ts: Task[]) => ts.filter((t) => !t.fixed && !NON_STUDY.has(t.type))
export const doneMin = (ts: Task[]) => ts.reduce((s, t) => s + (t.status === 'done' ? t.done_minutes || t.est_minutes || 0 : t.done_minutes || 0), 0)

const inCache = (raw: any, fn: (ts: Task[]) => Task[]) => raw?.day?.tasks ? { ...raw, day: { ...raw.day, tasks: fn(raw.day.tasks) } } : raw?.tasks ? { ...raw, tasks: fn(raw.tasks) } : raw
/** One edit in a list of tasks; null takes the task out, a whole task that is not there is put back. */
export const editTasks = (ts: Task[], id: string, p: Partial<Task> | null) =>
  !p ? ts.filter((t) => t.id !== id) : ts.some((t) => t.id === id) ? ts.map((t) => (t.id === id ? { ...t, ...p } : t)) : p.title ? [...ts, p as Task] : ts

export interface TaskActions { toggle: (t: Task) => void; skip: (t: Task) => void; tomorrow: (t: Task) => void; openMenu: (t: Task, putOff?: boolean) => void }
/** Optimistic task mutations: `update(id, patch)` edits local state, `null` removes the task. Every one of them can be undone from its toast. */
export function useTaskActions(update: (id: string, p: Partial<Task> | null) => void, after?: () => void): TaskActions & { sheets: ComponentChildren } {
  const [menu, setMenu] = useState<{ t: Task; putOff?: boolean } | null>(null)
  const [edit, setEdit] = useState<Task | null>(null), [move, setMove] = useState<Task | null>(null)
  const put = (id: string, p: Partial<Task> | null) => { update(id, p); void patchCache('/plan/today', (v: any) => inCache(v, (ts) => editTasks(ts, id, p))) }
  const undo = (t: Task, now: Partial<Task> | null) => {
    put(t.id, t)
    patchTask(t.id, { date: t.date, sort: t.sort, status: t.status, done_minutes: t.done_minutes ?? 0, est_minutes: t.est_minutes }).then(() => after?.()).catch((e: any) => { put(t.id, now); toast(e.message || 'Could not undo') })
  }
  const run = async (t: Task, local: Partial<Task> | null, call: () => Promise<any>, msg: string) => {
    const back = { label: 'Undo', run: () => undo(t, local) }
    put(t.id, local); toast(msg, back)
    try { const r = await call(); if (isQueued(r)) toast('Saved offline, will sync', back); after?.() }
    catch (e: any) { put(t.id, t); toast(e?.message || 'Could not save') }
  }
  const reopen = (t: Task) => run(t, { status: 'todo', done_minutes: 0, auto_done: 0, auto_reason: null }, () => patchTask(t.id, { status: 'todo', done_minutes: 0 }), 'Back on the list')
  const toggle = (t: Task) => { void (t.status === 'done' ? reopen(t) : run(t, { status: 'done', done_minutes: t.est_minutes }, () => completeTask(t.id, t.est_minutes), 'Marked done')) }
  const skip = (t: Task) => { void (t.status === 'skipped' ? reopen(t) : run(t, { status: 'skipped' }, () => patchTask(t.id, { status: 'skipped' }), 'Skipped')) }
  const moveTo = (t: Task, date: string) => { void run(t, null, () => patchTask(t.id, { date }), date === addDays(today(), 1) ? 'Moved to tomorrow' : `Moved to ${fmtDate(date)}`) }
  const tomorrow = (t: Task) => moveTo(t, nextDay(t))
  const pick = (fn: (t: Task) => void) => () => { const t = menu!.t; setMenu(null); fn(t) }
  const t = menu?.t
  const sheets = (
    <>
      {t && (
        <Sheet title={menu.putOff ? 'Not today' : 'Task options'} onClose={() => setMenu(null)}>
          <p class="tsk-of"><Title s={t.title} /></p>
          {!menu.putOff && <Row flat name={t.status === 'done' ? 'Mark as not done' : 'Mark done'} onClick={pick(toggle)} />}
          {t.status !== 'done' && <Row flat name={t.status === 'skipped' ? 'Put it back' : 'Skip'} meta={t.status === 'skipped' ? undefined : "Take it off today's list"} onClick={pick(skip)} />}
          {!t.fixed && t.status !== 'done' && <>
            <Row flat name={nextDay(t) === addDays(today(), 1) ? 'Move to tomorrow' : `Move to ${fmtDate(nextDay(t))}`} onClick={pick(tomorrow)} />
            <Row flat name="Move to another day" onClick={pick(setMove)} />
          </>}
          {t.status !== 'done' && <Row flat name="Edit minutes" meta={`Now ${dur(t.est_minutes)}`} onClick={pick(setEdit)} />}
          {!menu.putOff && chapterOf(t) && <Row flat name="Open the chapter" to={'syllabus/' + chapterOf(t)} />}
        </Sheet>
      )}
      {edit && <EditMinutes t={edit} onClose={() => setEdit(null)} onSave={(m) => { void run(edit, { est_minutes: m }, () => patchTask(edit.id, { est_minutes: m }), 'Saved'); setEdit(null) }} />}
      {move && <MoveTask t={move} onClose={() => setMove(null)} onMove={(date) => { setMove(null); moveTo(move, date) }} />}
    </>
  )
  return { toggle, skip, tomorrow, openMenu: (t, putOff) => setMenu({ t, putOff }), sheets }
}

/** The day after the task's, or after today when its day has passed. */
const nextDay = (t: Task) => addDays(t.date < today() ? today() : t.date, 1)
const chapterOf = (t: Task) => t.topic_id || t.target_topic_id
function MoveTask({ t, onClose, onMove }: { t: Task; onClose: () => void; onMove: (date: string) => void }) {
  const [d, setD] = useState(nextDay(t))
  return (
    <Sheet title="Move to another day" onClose={onClose}>
      <p class="tsk-of"><Title s={t.title} /></p>
      <Field label="New day"><input type="date" value={d} min={today()} onInput={(e) => setD((e.target as HTMLInputElement).value)} /></Field>
      <button class="btn primary block" disabled={!d || d === t.date || d < today()} onClick={() => onMove(d)}>Move task</button>
    </Sheet>
  )
}

function EditMinutes({ t, onClose, onSave }: { t: Task; onClose: () => void; onSave: (m: number) => void }) {
  const [v, setV] = useState(String(t.est_minutes))
  return (
    <Sheet title="Edit minutes" onClose={onClose}>
      <Field label="Minutes" hint={t.min_minutes ? `Short on time? ${dur(t.min_minutes)} is still worth doing.` : undefined}>
        <input type="number" inputMode="numeric" min="5" step="5" value={v} autoFocus onInput={(e) => setV((e.target as HTMLInputElement).value)} />
      </Field>
      <button class="btn primary block" disabled={!(+v > 0)} onClick={() => onSave(Math.round(+v))}>Save minutes</button>
    </Sheet>
  )
}

/** What a finished or put aside task says under its name. Nothing for an open one. */
const stateLine = (t: Task) => t.status === 'done' ? (t.auto_done && t.auto_reason ? `Done by itself: ${t.auto_reason}` : `Done, ${dur(t.done_minutes || t.est_minutes)}`) : t.status === 'skipped' ? 'Put aside' : t.status === 'moved' ? 'Moved to another day' : ''
/** One task in a list: tap to start it, swipe or the button for the rest. Put it in <ul class="tsks">. `label` adds the kind of task. `empty` says why there is nothing to open. */
export function TaskRow({ t, act, label, empty }: { t: Task; act: TaskActions; label?: boolean; empty?: string }) {
  const lp = useLongPress(() => { if (can) act.openMenu(t) })
  const [swiped, setSwiped] = useState(false)
  const from = useRef([0, 0])
  const gym = isGymTask(t), done = t.status === 'done', can = !gym && t.status !== 'moved', state = stateLine(t)
  const and = (fn: (t: Task) => void) => () => { setSwiped(false); fn(t) }
  return (
    <li class={state ? 'off' : ''} {...lp}
      onTouchStart={(e) => { lp.onTouchStart(); from.current = [e.touches[0].clientX, e.touches[0].clientY] }}
      onTouchEnd={(e) => {
        lp.onTouchEnd(e)
        const dx = e.changedTouches[0].clientX - from.current[0], dy = e.changedTouches[0].clientY - from.current[1]
        if (can && Math.abs(dx) > 55 && Math.abs(dy) < 40) { e.preventDefault(); setSwiped(!swiped) }
      }}>
      <Row time={done ? undefined : startsAt(t)} gut={done ? <Box state="on" /> : undefined} name={<Title s={t.title} />}
        meta={state || empty || (!gym && [label && typeLabel(t), dur(t.est_minutes)].filter(Boolean).join(', ')) || undefined}
        onClick={can && !empty ? () => { startTask(t).catch((e) => cantStart(e)) } : undefined}
        control={can ? <button type="button" class="icon-btn" aria-label={`Task options: ${t.title}`} aria-haspopup="dialog" onClick={() => act.openMenu(t)}><Icon.more size={20} /></button> : undefined} />
      {swiped && <div class="k-links tsk-do">
        <button type="button" class="k-txt" onClick={and(act.toggle)}>{done ? 'Mark as not done' : 'Mark done'}</button>
        {!done && <button type="button" class="k-txt" onClick={and(act.skip)}>{t.status === 'skipped' ? 'Put it back' : 'Skip'}</button>}
        {!done && !t.fixed && <button type="button" class="k-txt" onClick={and(act.tomorrow)}>Move</button>}
      </div>}
    </li>
  )
}
