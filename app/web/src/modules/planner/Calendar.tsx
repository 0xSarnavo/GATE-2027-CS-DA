import { useEffect, useRef, useState } from 'preact/hooks'
import { getFullPlan, getSettings, type PlanData } from '../../api'
import { Blank, Cells, LoadError, Row, Sec, Skeleton, type Cell } from '../../kit'
import { go } from '../../router'
import { dur, Title, useTaskActions } from '../../tasks'
import type { Day } from '../../types'
import { Header, Icon, Seg, useLoad } from '../../ui'
import { addDays, cx, fmtDate, today as todayFn } from '../../util'
import { MONTH_KEYS, byTime, clampMonth, dayCell, dayStat, monthGrid, monthLabel, updateTaskInDays, weeksWithDays } from './calendar-lib'
import { splitDay, startsAt } from './day'
import { DayMark, DayTasks, dayText, folded, span } from './DayTasks'

type View = 'month' | 'agenda'
const long = (d: string) => fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')

function useCalendar() {
  const plan = useLoad<PlanData>(getFullPlan, []), settings = useLoad(() => getSettings().catch(() => ({} as Record<string, any>)), [])
  return { plan, exam: (settings.data?.exam_date as string | undefined) ?? '', studyDay: Number(settings.data?.streak_study_min) || 60 }
}

export default function Calendar({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const [a, b] = parts
  return a === 'day' && b ? <DayPage date={b} /> : <Overview view={a === 'agenda' ? 'agenda' : 'month'} month={query.get('m') ?? ''} />
}

function Overview({ view, month }: { view: View; month: string }) {
  const { plan, exam, studyDay } = useCalendar(), t0 = todayFn()
  const ym = clampMonth(/^\d{4}-\d\d$/.test(month) ? month : t0.slice(0, 7))
  return (
    <>
      <Header title="Calendar" />
      <main class="page k-flush cld">
        <div class="k-pad"><Seg value={view} onChange={(v) => go(v === 'agenda' ? 'calendar/agenda' : 'calendar?m=' + ym, true)} options={[['month', 'Month'], ['agenda', 'Agenda']]} /></div>
        {plan.loading ? <Skeleton rows={6} /> : !plan.data ? <LoadError error={plan.error} retry={plan.reload} />
          : view === 'month' ? <Month ym={ym} days={plan.data.days} exam={exam} studyDay={studyDay} t0={t0} /> : <Agenda plan={plan.data} exam={exam} t0={t0} />}
      </main>
    </>
  )
}

const CELL_TEXT: Record<'on' | 'half' | '', string> = { on: 'study day', half: 'some study', '': '' }
function Month({ ym, days, exam, studyDay, t0 }: { ym: string; days: Day[]; exam: string; studyDay: number; t0: string }) {
  const i = MONTH_KEYS.indexOf(ym), to = (k: number) => { if (MONTH_KEYS[k]) go('calendar?m=' + MONTH_KEYS[k], true) }
  const map = new Map(days.map((d) => [d.date, d])), touch = useRef([0, 0]), grid = monthGrid(ym)
  const some = { mock: false, exam: grid.includes(exam) }
  const cells = grid.map((date) => {
    if (!date) return <span />
    const d = map.get(date), s = dayStat(d), state = dayCell(s.done, studyDay)
    if (s.mock) some.mock = true
    return (
      <button type="button" class={cx('cld-day', !d && 'out')} aria-current={date === t0 ? 'date' : undefined} onClick={() => go('calendar/day/' + date)}
        aria-label={[long(date), date === t0 && 'today', date === exam && 'exam day', CELL_TEXT[state], s.mock && 'mock test', !d && 'not in the plan'].filter(Boolean).join(', ')}>
        <span class={cx('cld-c', state)}>{+date.slice(8)}</span>
        {date === exam ? <Icon.flag size={14} /> : s.mock && <i class="cld-dot" />}
      </button>
    )
  })
  const legend: [Cell, string][] = [['on', `${dur(studyDay)} of study or more`], ['half', 'Some study'], ['', 'Nothing logged']]
  return (
    <section aria-label={monthLabel(ym)} onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY] }}
      onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - touch.current[0], dy = e.changedTouches[0].clientY - touch.current[1]; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) to(dx < 0 ? i + 1 : i - 1) }}>
      <div class="pln-week">
        <button type="button" class="icon-btn" aria-label="Previous month" disabled={i <= 0} onClick={() => to(i - 1)}><Icon.back /></button>
        <h2 aria-live="polite">{monthLabel(ym)}</h2>
        <button type="button" class="icon-btn flip" aria-label="Next month" disabled={i >= MONTH_KEYS.length - 1} onClick={() => to(i + 1)}><Icon.back /></button>
      </div>
      <div class="k-pad cld-grid">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span class="cld-w" aria-hidden="true">{d}</span>)}{cells}</div>
      <ul class="k-pad k-meta cld-legend">
        {legend.map(([c, text]) => <li><Cells cells={[c]} />{text}</li>)}
        {some.mock && <li><i class="cld-dot" />Mock test</li>}{some.exam && <li><Icon.flag size={14} />Exam day</li>}
      </ul>
    </section>
  )
}

/** Every day from today on, week by week. A day opens its page, where the tasks can be started and changed. */
function Agenda({ plan, exam, t0 }: { plan: PlanData; exam: string; t0: string }) {
  const weeks = weeksWithDays(plan.weeks, plan.days, t0), [shown, setShown] = useState(2), end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = end.current; if (!el || shown >= weeks.length || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setShown((n) => n + 2) }, { rootMargin: '400px' })
    io.observe(el); return () => io.disconnect()
  }, [shown, weeks.length])
  if (!weeks.length) return <Blank>There are no planned days from today on.</Blank>
  return <>
    {weeks.slice(0, shown).map(({ week, days }) => (
      <section key={week.id} aria-label={`Week ${week.week_no}`}>
        <Sec title={`Week ${week.week_no}`} fact={span(week.start_date, week.end_date)} />
        {week.title && <p class="k-pad k-meta cld-title"><Title s={week.title} /></p>}
        {days.map((d) => {
          const { name, meta, over } = dayText(d, t0, exam), tasks = byTime(d.tasks.filter((t) => t.type !== 'job' && t.status !== 'moved')), { pile } = splitDay(tasks, -1), aside = folded(tasks)
          return (
            <div key={d.date} class="cld-ag">
              <Row gut={<DayMark date={d.date} />} name={name} meta={(meta || over) && <>{meta}{over && <span class="pln-over">{over}</span>}</>} to={'calendar/day/' + d.date} />
              <ul>
                {tasks.filter((t) => !pile.includes(t) && !aside.includes(t)).map((t) => <li class={t.status === 'done' || t.status === 'skipped' ? 'off' : ''}><span>{startsAt(t)}</span><span><Title s={t.title} />{t.status === 'done' ? ', done' : t.status === 'skipped' ? ', put aside' : ''}</span></li>)}
                {pile.length > 0 && <li class="off"><span /><span>And tasks from earlier days</span></li>}
                {aside.length > 0 && <li class="off"><span /><span>And tasks that were put aside</span></li>}
              </ul>
            </div>
          )
        })}
      </section>
    ))}
    {shown < weeks.length && <div ref={end} class="k-pad"><button type="button" class="btn" onClick={() => setShown((n) => n + 2)}>Show more weeks</button></div>}
  </>
}

function DayPage({ date }: { date: string }) {
  const { plan, exam } = useCalendar(), t0 = todayFn()
  const act = useTaskActions((id, p) => plan.set((d) => d && { ...d, days: updateTaskInDays(d.days, id, p) }), plan.reload)
  const head = <Header title={long(date)} />
  if (plan.loading) return <>{head}<main class="page k-flush"><Skeleton rows={5} /></main></>
  if (!plan.data) return <>{head}<main class="page k-flush"><LoadError error={plan.error} retry={plan.reload} /></main></>
  const days = plan.data.days, d = days.find((x) => x.date === date), first = days[0]?.date ?? date, last = days[days.length - 1]?.date ?? date
  const to = (n: number) => go('calendar/day/' + addDays(date, n), true), { name, meta, over } = dayText(d ?? { date, tasks: [] }, t0, exam)
  return (
    <>
      {head}
      <main class="page k-flush cld">
        <div class="pln-week">
          <button type="button" class="icon-btn" aria-label="Previous day" disabled={date <= first} onClick={() => to(-1)}><Icon.back /></button>
          <div class="cld-sum"><b>{name}</b>{meta && <span class="k-meta">{meta}</span>}{over && <span class="k-meta pln-over">{over}</span>}</div>
          <button type="button" class="icon-btn flip" aria-label="Next day" disabled={date >= last} onClick={() => to(1)}><Icon.back /></button>
        </div>
        {date < first || date > last ? <Blank>This day is not in the plan.</Blank> : <div class="pln-in"><DayTasks key={date} date={date} d={d} act={act} after={plan.reload} /></div>}
      </main>
      {act.sheets}
    </>
  )
}
