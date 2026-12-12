import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { getEnergyAnalytics, getPeriodAnalytics, getScores, getStats, getSubjects } from '../../api'
import { Bars, Columns, Trend } from '../../charts'
import { LoadError, MarksRow, Row, Sec, Skeleton, useMarks } from '../../kit'
import { fills, rightPerCell, stateOf, why, type Paper } from '../../marks'
import { usePrefs } from '../../store'
import { dur, RunMove } from '../../tasks'
import { Header, Seg, useLoad } from '../../ui'
import { addDays, fmtDate, today } from '../../util'
import { moduleEnabled, useModules } from '../index'
import { Opener } from '../planner/TaskList'
import { ranked } from '../practice/Priority'
import { continueChapter } from '../syllabus/continue'
import { PaperSwitch } from '../syllabus/Sheet'

const dm = (d: string) => fmtDate(d, { day: 'numeric', month: 'short' })
/** "2.5 h", or "40 min" when no column reaches an hour: one unit in a chart, short enough to stand under a column. */
const short = (m: number, most: number) => (!m ? undefined : most < 60 ? `${Math.round(m)} min` : `${Math.max(1, Math.round(m / 6)) / 10} h`)
const r1 = (n: number) => Math.round(n * 10) / 10
/** Where the light part of the week chart stops. A week that was handed more than this by moved tasks would flatten all the others. */
const WEEK = 50 * 60

/** The record: the paper with what is covered, then what the last weeks looked like. Nothing here counts what was not done. */
export default function Progress() {
  useModules()
  const { papers } = usePrefs()
  const practice = moduleEnabled('practice'), mocks = moduleEnabled('mocks')
  const m = useMarks(), q = useLoad(() => getStats(), []), scores = useLoad(() => (mocks ? getScores() : Promise.resolve(null)).catch(() => null), [mocks])
  const head = <Header title="Progress" onBack />
  if ((practice && m.loading) || q.loading) return <>{head}<main class="page k-flush"><Skeleton rows={8} /></main></>
  if (!m.sheet && q.error && !q.data) return <>{head}<main class="page k-flush"><LoadError error={q.error} retry={() => { m.reload(); q.reload() }} /></main></>

  const st = (q.data ?? {}) as any, { sheet, next, weightage: w, topics, paper } = m
  const begun = sheet?.rows.filter((r) => r.filled || r.half) ?? [], taken = (scores.data?.mocks ?? []) as Mock[]
  const days = (st.by_day ?? []) as { date: string; minutes: number }[], answers = (st.accuracy_by_topic ?? []) as Answered[]
  const charts = days.some((d) => d.minutes > 0) || answers.length > 0
  // a run is worth a word from 2 days on
  const row = (['study', 'revision', 'gym'] as const).map((k) => [k, st.streaks?.[k]?.current ?? 0] as const).filter(([, n]) => n > 1)
  const runs = row.length > 0 && `In a row: ${row.map(([k, n]) => `${k} ${n} days`).join(', ')}`
  return <>
    {head}
    <main class="page k-flush prg">
      {practice && <PaperSwitch />}
      {sheet && topics && w && <>
        <div class="k-pad prg-top">
          <span class="k-display">{sheet.covered || 100}</span>
          <p><b>{sheet.covered ? 'of 100 marks covered' : `marks in the ${paper} paper`}</b><br />
            <span class="k-meta">{sheet.covered ? `${paper} paper` : begun.length ? `Started in ${begun.length === 1 ? begun[0].name : `${begun.length} subjects`}` : 'One cell is one mark. Right answers fill them.'}{runs && <><br />{runs}</>}</span></p>
        </div>
        {!sheet.covered && next && <div class="k-pad prg-move"><RunMove title={`${stateOf(next) === 'new' ? 'Start' : 'Continue'} ${next.name}`}
          line={rightPerCell(next, paper, w) ? `${rightPerCell(next, paper, w)} right answers fill the first cell` : fills(next, paper, w) || why(next, paper, w)} run={() => continueChapter(next)} /></div>}
        <div class="prg-sheet">{sheet.rows.map((r) => <MarksRow key={r.id} row={r} size="sm" next={!sheet.covered && r.id === next?.parent_id} />)}</div>
        <div class="prg-more">
          <Row flat name="Where the marks are" meta={`${ranked(topics, w, paper).half} chapters hold half of the paper`} to="priority" />
          {mocks && <Qualify data={scores.data} paper={paper} />}
        </div>
      </>}
      {!sheet && mocks && <div class="prg-more"><Qualify data={scores.data} paper={paper} /></div>}
      {practice && !sheet && m.error && <LoadError error={m.error} retry={m.reload} />}

      {!sheet && runs && <p class="k-pad prg-run">{runs}</p>}
      {q.error && !q.data ? <LoadError error={q.error} retry={q.reload} /> : <>
        {charts && <StudyTime st={st} days={days} />}
        {answers.length > 0 && <RightAnswers rows={answers} />}
        {charts && <Period />}
      </>}
      {mocks && (papers === 'both' ? (['CS', 'DA'] as const) : [paper]).map((p) => <MockScores key={p} paper={p} data={scores.data} />)}
      {answers.length > 0 && <Energy />}
      {!charts && !taken.length && !q.error && <p class="k-pad k-meta prg-run">{begun.length ? 'Charts cover the last 30 days. They fill in after your next session.' : 'Nothing to chart yet. This fills in after your first session.'}</p>}
    </main>
  </>
}

// ---------- the last 30 days ----------
/** Weeks with what was planned behind them; until there are two weeks to compare, the days. */
function StudyTime({ st, days }: { st: any; days: { date: string; minutes: number }[] }) {
  const total = days.reduce((n, d) => n + d.minutes, 0), day = today()
  if (!total) return null
  const weeks = (st.plan_adherence?.by_week ?? []) as { start_date: string; planned_min: number; done_min: number }[], from = weeks.findIndex((w) => w.done_min > 0)
  const shown = from < 0 ? [] : weeks.slice(from), byWeek = shown.length > 1
  const name = (d: string) => (d <= day && day < addDays(d, 7) ? 'This week' : dm(d))
  const cut = shown.some((w) => w.planned_min > WEEK), recent = days.filter((d) => week(7).includes(d.date)).reduce((n, d) => n + d.minutes, 0), n = byWeek || recent < total ? 30 : 7
  return <section>
    <Sec title="Study time" fact={`${dur(total)} in ${n} days`} />
    <div class="k-pad">
      {byWeek ? <>
        <Columns top={Math.max(WEEK, ...shown.map((w) => w.done_min))} data={shown.map((w) => ({ label: name(w.start_date), front: w.done_min, back: w.planned_min, value: short(w.done_min, Math.max(...shown.map((x) => x.done_min))) }))}
          say={`Study time by week. ${shown.map((w) => `${name(w.start_date)}: ${dur(w.done_min)} of ${dur(w.planned_min)} planned`).join('. ')}.`} />
        <p class="k-meta cht-note">The light part is what the plan had{cut ? `, cut off at ${WEEK / 60} h` : ''}.</p>
      </> : <Days days={days} n={n} />}
    </div>
  </section>
}
const week = (n: number, to = today()) => Array.from({ length: n }, (_, i) => addDays(to, i - n + 1))
const dayName = (d: string) => (d === today() ? 'Today' : fmtDate(d, { weekday: 'short' }))
function Days({ days, n }: { days: { date: string; minutes: number }[]; n: number }) {
  const of = (d: string) => days.find((x) => x.date === d)?.minutes ?? 0
  const name = n === 7 ? dayName : dm
  return <Columns data={week(n).map((d) => ({ label: name(d), front: of(d), value: short(of(d), Math.max(...week(n).map(of))) }))}
    say={`Study time by day. ${week(n).filter(of).map((d) => `${name(d)}: ${dur(of(d))}`).join('. ')}.`} />
}

/** Chapter names hold commas, so each gets its own line. */
const lines = (xs: { name: string }[]) => xs.map((x, i) => <>{i > 0 && <br />}{x.name}</>)
interface Answered { topic_id: string; name: string; attempts: number; correct: number }
const bar = (x: Answered) => ({ name: x.name, value: `${x.correct} of ${x.attempts}`, part: x.correct / x.attempts, to: 'syllabus/' + x.topic_id })
function RightAnswers({ rows }: { rows: Answered[] }) {
  const [all, setAll] = useState(false), sorted = [...rows].sort((a, b) => a.correct / a.attempts - b.correct / b.attempts || b.attempts - a.attempts)
  const few = all || sorted.length <= 6
  return <section>
    <Sec title="Right answers by chapter" fact="30 days" />
    <Bars rows={(few ? sorted : sorted.slice(0, 5)).map(bar)} />
    {!few && <div class="tdy-more"><Opener flat name={`Show all ${sorted.length} chapters`} onClick={() => setAll(true)} /></div>}
  </section>
}

/** A shorter or longer look back: study days, questions a day, time by subject, best and weakest chapters. */
function Period() {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly')
  const { data: d, error, reload } = useLoad(() => getPeriodAnalytics(period).then((x) => ({ ...x, period })), [period]), subjects = useLoad(() => getSubjects().catch(() => []), []).data ?? []
  const n = period === 'weekly' ? 7 : 30, ready = d?.period === period
  const body = (): ComponentChildren => {
    const hours = ((d.hours ?? []) as { subject_id: string | null; done_min: number }[]).filter((x) => x.subject_id && x.done_min > 0).sort((a, b) => b.done_min - a.done_min)
    const by = new Map(((d.accuracy ?? []) as { date: string; attempted: number; correct: number }[]).map((x) => [x.date, x])), asked = [...by.values()].reduce((k, x) => k + x.attempted, 0), right = [...by.values()].reduce((k, x) => k + x.correct, 0)
    const best = ((d.best_chapters ?? []) as (Answered & { accuracy: number })[]).filter((x) => x.accuracy >= .7).slice(0, 3), weak = ((d.worst_chapters ?? []) as (Answered & { accuracy: number })[]).filter((x) => x.accuracy < .7).slice(0, 3)
    if (!hours.length && !asked) return <p class="k-pad k-meta cht-note">No study or answers logged in these {n} days.</p>
    return <>
      <div class="prg-facts">
        {d.study_days > 0 && <Row flat name="Study days" count={d.study_days} />}
        {best.length > 0 && <Row flat name="Going well" meta={lines(best)} />}
        {weak.length > 0 && <Row flat name="Worth another look" meta={lines(weak)} />}
      </div>
      {asked > 0 && <><Sec title="Questions a day" fact={`${right} of ${asked} right`} /><div class="k-pad">
        <Columns data={week(n, d.to).map((x) => { const a = by.get(x); return { label: n === 7 ? dayName(x) : dm(x), front: a?.correct ?? 0, back: a?.attempted ?? 0, value: a ? `${a.correct}/${a.attempted}` : undefined } })}
          say={`Questions a day. ${[...by.values()].map((x) => `${dm(x.date)}: ${x.correct} of ${x.attempted} right`).join('. ')}.`} />
        <p class="k-meta cht-note">The whole column is what you answered, the dark part was right.</p></div></>}
      {hours.length > 0 && <><Sec title="Time by subject" /><Bars rows={hours.map((x) => ({ name: subjects.find((k) => k.id === x.subject_id)?.name ?? x.subject_id, value: dur(x.done_min), part: x.done_min / hours[0].done_min }))} /></>}
    </>
  }
  return <section aria-label="Look back">
    <div class="k-pad prg-seg"><Seg value={period} onChange={setPeriod} options={[['weekly', 'Last 7 days'], ['monthly', 'Last 30 days']]} /></div>
    {ready ? body() : error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={3} />}
  </section>
}

/** Right answers grouped by sleep, energy and the time of day. Days without a check-in only count for the time of day. */
function Energy() {
  const [open, setOpen] = useState(false)
  return <div class={open ? 'tdy-more prg-fold open' : 'tdy-more prg-fold'}><Opener flat name="Sleep, energy and time of day" meta="How they go with your right answers" open={open} onClick={() => setOpen(!open)} />{open && <EnergyBars />}</div>
}
function EnergyBars() {
  const { data, error, reload } = useLoad(getEnergyAnalytics, [])
  if (!data) return error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={3} />
  const group = (title: string, key: (x: any) => string | undefined) => {
    const g = new Map<string, Answered>()
    for (const x of data.items ?? []) { const k = key(x); if (!k) continue; const e = g.get(k) ?? { topic_id: '', name: k, attempts: 0, correct: 0 }; e.attempts += x.attempts; e.correct += x.correct; g.set(k, e) }
    return g.size > 0 && <><Sec title={title} /><Bars rows={[...g.values()].sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name) || a.name.localeCompare(b.name, 'en', { numeric: true })).map((x) => ({ ...bar(x), to: undefined }))} /></>
  }
  return <>
    {group('Time of day', (x) => (x.hour < 12 ? ORDER[0] : x.hour < 17 ? ORDER[1] : ORDER[2]))}
    {group('Hours of sleep', (x) => (x.sleep_hours == null ? undefined : `${Math.floor(x.sleep_hours)} h`))}
    {group('Energy', (x) => (x.energy == null ? undefined : `${x.energy} of 5`))}
    {!(data.items ?? []).some((x: any) => x.sleep_hours != null || x.energy != null) && <p class="k-pad k-meta cht-note">Sleep and energy show up here once you log them in a check-in.</p>}
  </>
}
const ORDER = ['Morning', 'Afternoon', 'Evening']

// ---------- mocks ----------
export interface Mock { id: string; date: string; paper: string; raw_score: number; max_score: number | null; label: string | null }
export const outOf100 = (m: Mock) => (m.raw_score / (m.max_score || 100)) * 100
const latestCut = (data: any, paper: Paper) => ((data?.cutoff_points ?? []) as { paper: string; year: number; score: number; category: string }[]).filter((x) => x.paper === paper).sort((a, b) => b.year - a.year)

function MockScores({ paper, data }: { paper: Paper; data: any }) {
  const ms = ((data?.mocks ?? []) as Mock[]).filter((x) => x.paper === paper), last = ms.at(-1), cut = latestCut(data, paper)[0]
  if (!last) return null
  const refs = [data.target && { label: `Target ${data.target}`, y: data.target }, cut && { label: `Qualify ${cut.score}`, y: cut.score }].filter(Boolean) as { label: string; y: number }[]
  return <section>
    <Sec title={`${paper} mock scores`} fact="out of 100" />
    {ms.length > 1 && <div class="k-pad"><Trend points={ms.map((x) => ({ label: dm(x.date), score: outOf100(x) }))} refs={refs}
      say={`${paper} mock scores out of 100. ${ms.map((x) => `${dm(x.date)}: ${r1(outOf100(x))}`).join('. ')}.${refs.length ? ` ${refs.map((r) => r.label).join(', ')}.` : ''}`} /></div>}
    {ms.length > 1 ? <div class="tdy-more prg-all"><Row flat name="All mock scores" fact={`${ms.length} ${paper} papers`} to="log/mocks" /></div>
      : <Row n={Math.round(outOf100(last))} name={dm(last.date)} meta={refs.map((r) => r.label).join(', ')} to="log/mocks" />}
  </section>
}

const cutOf = (x: any) => x.cutoff_score ?? x.score ?? x.cutoff
/** What was enough in past papers, and what programmes asked for. */
function Qualify({ data, paper }: { data: any; paper: Paper }) {
  const [open, setOpen] = useState(false), cuts = latestCut(data, paper)
  const programmes = ((data?.cutoffs?.programmes ?? data?.cutoffs?.target_programmes ?? []) as any[]).filter((x) => !x.paper || x.paper === paper)
  if (!cuts.length) return null
  return <div class={open ? 'tdy-more open' : 'tdy-more'}>
    <Opener flat name="Marks to qualify" meta={`${cuts[0].score} in the ${cuts[0].year} ${paper} paper`} open={open} onClick={() => setOpen(!open)} />
    {open && <div class="prg-in">
      {cuts.map((x) => <Row flat name={String(x.year)} fact={`${x.score} marks, ${x.category}`} />)}
      {programmes.length > 0 && <><Sec title="What programmes asked for" fact="GATE score" />
        {programmes.map((x) => <Row flat name={`${x.institute ?? ''}${x.institute ? ', ' : ''}${x.programme ?? x.name ?? ''}`} meta={[x.year, x.round, x.category === 'GEN' ? 'general' : x.category].filter(Boolean).join(', ')} fact={cutOf(x) <= 100 && 'marks'} count={cutOf(x)} />)}</>}
      <p class="k-pad k-meta cht-note">From public pages, some of them unofficial. A guide, not a promise of admission.</p>
    </div>}
  </div>
}
