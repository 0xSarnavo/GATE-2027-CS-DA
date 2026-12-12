import { useState } from 'preact/hooks'
import { getFullPlan, getToday, patchWeek, reschedule, undoRevision, isQueued, clearOuts, type PlanData } from '../../api'
import { Box, LoadError, Row, Sec, Skeleton } from '../../kit'
import { go } from '../../router'
import { cantStart, dur, Title, useTaskActions, type TaskActions } from '../../tasks'
import type { Day, Goal, Week } from '../../types'
import { Header, Icon, Sheet, toast, useLoad } from '../../ui'
import { cx, dayOf, fmtDate, today } from '../../util'
import { Capacity } from './Capacity'
import { updateTaskInDays } from './calendar-lib'
import { DayMark, dayText, DayTasks, sentence, short, span } from './DayTasks'
import { bringBack, PileSheet } from './PileUp'
import { planDate } from './plan-date'
import { inPile, putAside } from './restart'
import { Opener } from './TaskList'

const have = (g: Goal) => g.current ?? g.progress ?? (g.done ? g.target ?? 1 : 0)
const isDone = (g: Goal) => !!g.done || (!!g.target && have(g) >= g.target)

export default function Plan({ date }: { date?: string }) {
  const { data, error, loading, reload, set } = useLoad<PlanData>(getFullPlan, [])
  const now = useLoad(() => getToday().catch(() => undefined), [])
  const [open, setOpen] = useState<string | null>(null), [goals, setGoals] = useState(false), [early, setEarly] = useState(false)
  const [pile, setPile] = useState(false), [time, setTime] = useState(false)
  const [resch, setResch] = useState<any>(null), [busy, setBusy] = useState(false)
  const again = () => { reload(); now.reload() }
  const act = useTaskActions((id, p) => set((d) => d && { ...d, days: updateTaskInDays(d.days, id, p) }), reload)

  if (loading) return <><Header title="Plan" /><main class="page k-flush"><Skeleton rows={7} /></main></>
  if (!data) return <><Header title="Plan" /><main class="page k-flush"><LoadError error={error} retry={reload} /></main></>
  const { phases, weeks, days } = data, t0 = today(), target = planDate(date)
  let wi = weeks.findIndex((w) => w.start_date <= target && target <= w.end_date)
  if (wi < 0) wi = target < (weeks[0]?.start_date ?? '') ? 0 : weeks.length - 1
  const week = weeks[wi] as Week | undefined
  if (!week) return <><Header title="Plan" /><main class="page"><p>There is no plan yet.</p></main></>
  const phase = phases.find((p) => p.id === week.phase_id), to = (i: number) => { if (weeks[i]) { setOpen(null); go('plan/' + weeks[i].start_date, true) } }
  // the list is saved as a whole, so a goal that is not shown keeps its place in it
  const list = week.macro_goals.map((g, i) => ({ g, i })).filter(({ g }) => g.metric !== 'applications_sent')
  const nDone = list.filter(({ g }) => isDone(g)).length, next = list.find(({ g }) => !isDone(g))
  const toggleGoal = (i: number) => {
    const macro_goals = week.macro_goals.map((x, j) => (j === i ? { ...x, done: !x.done } : x))
    set((d) => d && { ...d, weeks: d.weeks.map((w) => (w.id === week.id ? { ...w, macro_goals } : w)) })
    patchWeek(week.id, { macro_goals }).then((r) => isQueued(r) && toast('Saved offline, will sync')).catch((e) => { toast(e.message); reload() })
  }
  const preview = async () => { setBusy(true); try { setResch(await reschedule(week.start_date, true)) } catch (e) { cantStart(e, 'You may be offline. Connect to reschedule.') } setBusy(false) }
  const wdays = days.filter((d) => d.date >= week.start_date && d.date <= week.end_date), day = days.find((d) => d.date === t0)
  // this week opens at today
  const gone = Math.max(0, wdays.findIndex((d) => d.date === t0))
  const row = (d: Day) => <DayRow key={d.date} d={d} t0={t0} act={act} open={open === d.date} onOpen={() => setOpen(open === d.date ? null : d.date)} after={reload} />
  const all = days.flatMap((d) => d.tasks), aside = putAside(clearOuts(), all, t0), missed = now.data?.missed, piled = all.some((t) => inPile(t, t0))
  // the server's Undo deletes the moved copies, also one that was finished or put aside since, so it is offered only while all of them are untouched
  const touched = all.some((t) => t.carried_over_from && t.status !== 'todo' && t.status !== 'moved' && dayOf(t.updated_at ?? '') === t0)
  const undoMoved = () => undoRevision(missed!.revision_id).then(() => { toast('The tasks are back on their old days'); again() }).catch((e) => cantStart(e, 'You may be offline. Connect to undo this.'))

  return (
    <>
      <Header title="Plan" right={<button class="icon-btn" aria-label="Open calendar" onClick={() => go('calendar')}><Icon.cal /></button>} />
      <main class="page k-flush pln">
        <div class="pln-week">
          <button class="icon-btn" aria-label="Previous week" disabled={wi === 0} onClick={() => to(wi - 1)}><Icon.back /></button>
          <h2 aria-live="polite">Week {week.week_no}, {span(week.start_date, week.end_date)}</h2>
          <button class="icon-btn flip" aria-label="Next week" disabled={wi === weeks.length - 1} onClick={() => to(wi + 1)}><Icon.back /></button>
        </div>
        {week.title && <p class="k-pad pln-title"><Title s={week.title} /></p>}
        <div class="k-pad"><Timeline phases={phases} weeks={weeks} cur={wi} onPick={to} />
          <p class="k-meta pln-phase">{phase && `${phase.name}, ${short(phase.start_date)} to ${short(phase.end_date)}`}</p></div>

        <div class="pln-rows">
          {list.length > 0 && <div class={goals ? 'tdy-more open' : 'tdy-more'}>
            <Opener flat name="Weekly goals" meta={sentence(nDone > 0 && `${nDone} of ${list.length} done`, next ? `next: ${next.g.text}` : 'all done')} open={goals} onClick={() => setGoals(!goals)} />
            {goals && <div class="pln-goals">{list.map(({ g, i }) => (
              <button type="button" class="k-row" role="checkbox" aria-checked={isDone(g)} onClick={() => toggleGoal(i)}>
                <span class="k-g"><Box state={isDone(g) ? 'on' : undefined} label="" /></span><span class="k-b"><b><Title s={g.text} /></b>{!!g.target && have(g) > 0 && !isDone(g) && <span class="k-meta">{have(g)} of {g.target}</span>}</span>
              </button>))}</div>}
          </div>}
          {missed && !missed.undone && missed.moved > 0 && !touched && <div class="k-ctl"><div class="k-row flat"><span class="k-b">Tasks from earlier days were moved to later dates on {short(now.data!.date)}.</span></div><button type="button" class="k-txt" onClick={undoMoved}>Undo</button></div>}
          {piled && <Row flat name="Clear old tasks" meta="Take out the tasks that were moved here from earlier days" onClick={() => setPile(true)} />}
          {aside && <Row flat name={`${aside.left.length} task${aside.left.length === 1 ? '' : 's'} put aside`} meta={`Cleared on ${short(aside.on)}`}
            control={<button type="button" class="k-txt" aria-label="Undo the clear-out" disabled={busy} onClick={() => { setBusy(true); void bringBack(aside.id, again).finally(() => setBusy(false)) }}>Undo</button>} />}
        </div>

        <Sec title="Days" />
        {wdays.slice(gone).map(row)}
        {gone > 0 && <div class={early ? 'tdy-more open' : 'tdy-more'}><Opener name="Earlier this week" open={early} onClick={() => setEarly(!early)} /></div>}
        {early && wdays.slice(0, gone).map(row)}
        <p class="k-pad pln-end"><button type="button" class="btn" disabled={busy} onClick={preview}>Reschedule week</button>{day && <button type="button" class="k-txt" aria-haspopup="dialog" onClick={() => setTime(true)}>Time available today</button>}</p>
      </main>
      {act.sheets}
      {pile && <PileSheet onClose={() => setPile(false)} after={again} />}
      {time && day && <Capacity date={t0} init={day.available_minutes ?? 180} onClose={() => setTime(false)} after={again} />}
      {resch && <Reschedule r={resch} week={week.start_date} onClose={() => setResch(null)} after={reload} />}
    </>
  )
}

function DayRow({ d, t0, act, open, onOpen, after }: { d: Day; t0: string; act: TaskActions; open: boolean; onOpen: () => void; after: () => void }) {
  const { empty, name, meta, over } = dayText(d, t0)
  return (
    <div class={cx('tdy-more', open && 'open', empty && 'pln-none')}>
      <Opener time={<DayMark date={d.date} />} open={open} onClick={onOpen} name={name} meta={(meta || over) && <>{meta}{over && <span class="pln-over">{over}</span>}</>} />
      {open && <div class="pln-in"><DayTasks date={d.date} d={d} act={act} after={after} /></div>}
    </div>
  )
}

/** The whole plan as one bar: the phases, the week on screen, today. A slider, so any week is one tap or an arrow key away. */
function Timeline({ phases, weeks, cur, onPick }: { phases: PlanData['phases']; weeks: Week[]; cur: number; onPick: (i: number) => void }) {
  const start = weeks[0].start_date, days = (d: string) => (Date.parse(d) - Date.parse(start)) / 864e5, all = days(weeks[weeks.length - 1].end_date) + 1
  const at = (d: string) => Math.max(0, Math.min(100, (days(d) / all) * 100)), w = weeks[cur]
  return (
    <div class="pln-bar">
      {phases.map((p) => <i class={cx(p.id === w.phase_id && 'on')} style={{ left: at(p.start_date) + '%', right: 100 - at(p.end_date) - 100 / all + '%' }} />)}
      <b style={{ left: at(w.start_date) + '%', width: 700 / all + '%' }} />
      <input type="range" min={0} max={weeks.length - 1} value={cur} aria-label="Week" aria-valuetext={`Week ${w.week_no}, ${span(w.start_date, w.end_date)}`} onChange={(e) => onPick(+e.currentTarget.value)} />
    </div>
  )
}

function Reschedule({ r, week, onClose, after }: { r: any; week: string; onClose: () => void; after: () => void }) {
  const [n, setN] = useState(12), [busy, setBusy] = useState(false), all: any[] = r.changes ?? []
  const apply = async () => {
    setBusy(true)
    try {
      const x: any = await reschedule(week, false)
      toast('Week rescheduled', x?.revision_id ? { label: 'Undo', run: () => undoRevision(x.revision_id).then(after).catch((e: any) => toast(e.message)) } : undefined)
      onClose(); after()
    } catch (e: any) { setBusy(false); toast(e.message) }
  }
  const say = (c: any) => c.op === 'resize' ? `${dur(c.prev_est)} becomes ${dur(c.est_minutes)}` : c.op === 'skip' ? 'Comes off the plan' : `${fmtDate(c.from)} to ${fmtDate(c.to)}, ${dur(c.est_minutes)}`
  return (
    <Sheet title="Reschedule week" onClose={onClose}>
      {!all.length ? <p class="tdy-p">Nothing to change. This week is already balanced.</p> : <>
        <p class="tdy-p">Spreads the open tasks of this week over days that have room{r.overflow?.length ? ', and moves what does not fit to the next weeks' : ''}. You can undo it.</p>
        <button class="btn primary block" disabled={busy} onClick={apply}>{busy ? 'Rescheduling...' : 'Reschedule week'}</button>
        <div class="pln-changes">{all.slice(0, n).map((c) => <Row flat name={<Title s={c.title ?? c.task_id} />} meta={say(c)} />)}</div>
        {all.length > n && <button type="button" class="k-txt pln-show" onClick={() => setN(n + 20)}>Show more changes</button>}
      </>}
    </Sheet>
  )
}
