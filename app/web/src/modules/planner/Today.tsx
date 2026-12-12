import { useEffect, useState } from 'preact/hooks'
import { getConceptProgress, getConcepts, getToday, getSettings, getCheckin, putCheckin, getSubjects, isQueued } from '../../api'
import { LoadError, Row, Sec, Skeleton, Tap, useMarks } from '../../kit'
import { go } from '../../router'
import { RunMove, Title, dur, editTasks, listOf, startTask, typeLabel, useTaskActions } from '../../tasks'
import type { Concept, Task, Today as TodayT } from '../../types'
import { Field, Header, Icon, Loading, Scale, Sheet, Stepper, toast, useLoad } from '../../ui'
import { dayDiff, fmtDate, today as todayFn } from '../../util'
import { changes, toForm, type Form } from '../habits/checkin'
import { moduleEnabled, useModules } from '../index'
import { begun, waitingCards } from '../review/waiting'
import { chapterStep, continueChapter } from '../syllabus/continue'
import { begin } from '../test/Test'
import { Capacity } from './Capacity'
import { range, splitDay, startsAt } from './day'
import { PileSheet } from './PileUp'
import { Restart, useRestart } from './RestartScreen'
import { inPile, toExam } from './restart'
import { SubjectOf } from './SubjectOf'
import { More, Tasks } from './TaskList'

/** Minutes since midnight in India, where the plan's times are. */
const clock = () => { const [h, m] = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).split(':').map(Number); return h * 60 + m }
const Wait = () => <main class="page k-flush wait"><Skeleton kind="text" rows={5} /></main>

export default function Today({ query }: { query?: URLSearchParams }) {
  const q = useLoad<TodayT>(getToday, [])
  const restart = useRestart(!!query && [...query.keys()].length > 0)
  if (restart === undefined) return <Wait />
  return restart ? <Restart last={restart} reload={q.reload} /> : <Day q={q} sheet={query?.get('sheet')} />
}

function Day({ q, sheet }: { q: ReturnType<typeof useLoad<TodayT>>; sheet?: string | null }) {
  useModules()
  const { data, error, loading, reload, set } = q
  const practice = moduleEnabled('practice'), review = moduleEnabled('review'), habits = moduleEnabled('habits')
  const settings = useLoad(() => getSettings().catch(() => ({} as Record<string, any>)), [])
  const checkin = useLoad(() => (habits ? getCheckin(todayFn()) : Promise.resolve(null)).catch(() => null), [habits])
  const m = useMarks()
  const deck = useLoad(() => (review ? waitingCards() : Promise.resolve(undefined)).catch(() => undefined), [review])
  const learn = useLoad(() => Promise.all([getConcepts().then((c) => c.items).catch(() => [] as Concept[]), getConceptProgress().catch(() => new Map<string, string>())]), [])
  const [now, setNow] = useState(clock)
  useEffect(() => {
    const refresh = () => { reload(); checkin.reload(); m.reload(); deck.reload(); learn.reload() }
    const timer = setInterval(() => { setNow(clock()); if (data?.date && data.date !== todayFn()) refresh() }, 60_000)
    addEventListener('online', refresh)
    return () => { clearInterval(timer); removeEventListener('online', refresh) }
  }, [data?.date])
  const [capOpen, setCapOpen] = useState(false), [checkinOpen, setCheckinOpen] = useState(false), [pileOpen, setPileOpen] = useState(false)
  // You and the reminders open these two with ?sheet=
  useEffect(() => { if (sheet === 'checkin') setCheckinOpen(true); if (sheet === 'time') setCapOpen(true); if (sheet) go('today?plan=1', true) }, [sheet])
  const act = useTaskActions((id, p) => set((d) => d?.day ? { ...d, day: { ...d.day, tasks: editTasks(d.day.tasks, id, p) } } : d), reload)

  if (loading) return <Wait />
  if (!data) return <><Header title="Today" /><main class="page k-flush"><LoadError error={error} retry={reload} /></main></>
  const here = data.date === todayFn(), tasks = data.day?.tasks ?? [], wrong = practice ? data.due.mistakes : 0
  // new cards are not due: they count only when nothing else waits
  const due = deck.data?.due.length ?? 0, fresh = due ? 0 : deck.data?.fresh.length ?? 0, cards = Math.min(due || fresh, 10), from = deck.data?.chapter
  /** A task that opens a list with nothing in it. */
  const empty = (t: Task) => { const list = listOf(t); return list === 'mistakes' && !wrong ? 'Nothing to redo yet' : list === 'cards' && !deck.loading && !cards ? 'No cards waiting' : undefined }
  const { focus, later, earlier, pile, closed, gym } = splitDay(tasks, here ? now : -1, (t) => !!empty(t))
  const days = settings.data?.exam_date ? dayDiff(data.date, settings.data.exam_date) : -1
  const mins = data.done_minutes ?? 0, asked = data.questions_done ?? 0, did = [mins && `${dur(mins)} done today`, asked && `${asked} question${asked === 1 ? '' : 's'}${mins ? '' : ' done today'}`].filter(Boolean).join(', ')
  const gymDone = !!checkin.data?.gym_done
  const toggleGym = async () => {
    const r = await putCheckin(data.date, { gym_done: !gymDone }).catch((e) => { toast(e.message); return null })
    if (!r) return
    checkin.set((c: any) => ({ ...c, gym_done: !gymDone }))
    if (isQueued(r)) toast('Saved offline, will sync')
    else reload()
  }
  const evening = here && now >= 20 * 60 && checkin.data && checkin.data.sleep_hours == null && checkin.data.energy == null && checkin.data.mood == null
  const next = m.next, step = next && learn.data && chapterStep(next, ...learn.data), open = later.length + earlier.length + pile.length, done = closed.filter((t) => t.status === 'done'), aside = closed.filter((t) => t.status === 'skipped')

  return (
    <>
      <main class="page k-flush k-wide tdy">
        <div class="tdy-l">
          <Header title={fmtDate(data.date, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}
            sub={(days >= 0 || did) && <>{toExam(days)}{days >= 0 && did && <br />}{did}</>}
            right={<Tap class="k-txt tdy-plan" to="plan"><Icon.plan size={20} />Plan</Tap>} />
          <section class="k-pad tdy-now" aria-label="Next">
            {focus ? <>
              {focus.line && <p class="tdy-when"><b>{focus.line}</b></p>}
              <h2 class="k-title"><Title s={focus.task.title} /></h2>
              <p class="k-meta">{typeLabel(focus.task)}</p>
              <RunMove title="Start" line={dur(focus.task.est_minutes)} run={() => startTask(focus.task)} />
              <p class="k-links"><button type="button" class="k-txt" onClick={() => act.toggle(focus.task)}>Mark done</button><button type="button" class="k-txt" aria-haspopup="dialog" onClick={() => act.openMenu(focus.task, true)}>Not today</button></p>
            </> : <>
              {!open && <p class="k-meta">{done.length ? 'Everything planned for today is done.' : aside.length ? 'Nothing else is planned for today.' : 'No plan for today.'}</p>}
              {next && learn.data && <RunMove title={`${begun([next], learn.data[1]).length ? 'Continue' : 'Start'} ${next.name}`} line={step?.line} run={() => continueChapter(next)} />}
              {!open && !closed.length && <p class="k-links"><Tap class="k-txt" to="plan">Open plan</Tap></p>}
            </>}
          </section>
          <SubjectOf chapter={focus ? focus.task.topic_id || focus.task.target_topic_id : next?.id} m={m} />
        </div>
        <div class="tdy-r">
          {(later.length > 0 || earlier.length > 0 || pile.length > 0 || closed.length > 0) && <section aria-label="Later today">
            <Sec title={later.length ? 'Later today' : 'Also today'} />
            <Tasks tasks={later} act={act} first={5} what="more tasks for today" empty={empty} />
            <More n={earlier.length} name={`earlier task${earlier.length === 1 ? '' : 's'} still open`} tasks={earlier} act={act} empty={empty} />
            <More show={pile.length > 0} name="Tasks from earlier days" meta="Moved here by the plan. Do them, or clear them." tasks={pile} act={act} empty={empty} end={pile.some((t) => inPile(t, data.date)) && <p class="k-pad tdy-clear"><button type="button" class="btn" onClick={() => setPileOpen(true)}>Clear old tasks</button></p>} />
            <More n={done.length} name={`task${done.length === 1 ? '' : 's'} done today`} tasks={done} act={act} />
            <More show={aside.length > 0} name="Put aside today" tasks={aside} act={act} />
          </section>}
          <section aria-label="Any time">
            {(cards > 0 || wrong > 0 || practice || gym || evening) && <Sec title="Any time" />}
            {cards > 0 && <Row n={cards} name={`${due ? '' : 'new '}card${cards === 1 ? '' : 's'}${due ? ' to review' : ''}`} meta={`${due ? 'About' : `From ${from!.name}, about`} ${Math.ceil(cards * .4)} min`} to={due ? `cards/review?limit=${cards}` : `cards/review?topic=${from!.id}&limit=10`} />}
            {wrong > 0 && <Row n={wrong} name={`mistake${wrong === 1 ? '' : 's'} to redo`} to="mistakes" />}
            {practice && <Row n={10} name="mixed questions" meta="From different chapters, about 15 min" onClick={() => begin('quick', { weak: true }, 10).catch((e) => toast(/fetch|network/i.test(e.message) ? 'You may be offline. Connect to start this.' : e.message))} />}
            {gym && <Row time={startsAt(gym)} name="Gym" meta={startsAt(gym) ? `Until ${range(gym).slice(-5)}` : undefined}
              control={checkin.data ? <button type="button" class="k-txt" aria-label={gymDone ? 'Logged, undo: gym' : 'Log it: gym'} onClick={toggleGym}>{gymDone ? 'Logged, undo' : 'Log it'}</button> : undefined} />}
            {evening && <Row name="How did today go?" meta="A 20-second check-in" onClick={() => setCheckinOpen(true)} />}
          </section>
        </div>
      </main>
      {act.sheets}
      {pileOpen && <PileSheet onClose={() => setPileOpen(false)} after={reload} />}
      {checkinOpen && <QuickCheckIn date={data.date} onClose={() => { setCheckinOpen(false); checkin.reload() }} />}
      {capOpen && <Capacity date={data.date} init={data.day?.available_minutes ?? 180} onClose={() => setCapOpen(false)} after={reload} />}
    </>
  )
}

/** Every answer is optional and starts empty: only what was entered is saved. It stays with the day it was opened on. */
function QuickCheckIn({ date: opened, onClose }: { date: string; onClose: () => void }) {
  const [date] = useState(opened)
  const { data, loading, error, reload } = useLoad(() => getCheckin(date), [date])
  const subjects = useLoad(getSubjects, [])
  const [was, setWas] = useState<Form | null>(null), [f, setF] = useState<Form | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { if (data) { setWas(toForm(data)); setF(toForm(data)) } }, [data])
  const set = (p: Partial<Form>) => setF((x) => ({ ...x!, ...p })), body = was && f && changes(was, f), auto = data?.auto_minutes ?? {}
  const save = async () => { setBusy(true); try { const r = await putCheckin(date, body!); toast(isQueued(r) ? 'Saved offline, will sync' : 'Check-in saved'); onClose() } catch (e: any) { toast(e.message); setBusy(false) } }
  const ids = Object.keys({ ...auto, ...f?.study_minutes })
  return <Sheet title="How did today go?" onClose={onClose}>{loading || !f ? <Loading error={error} retry={reload} /> : <div class="tdy-check">
    {ids.length > 0 && <p class="k-meta">{dur(data?.study_minutes_total ?? 0)} of study</p>}
    {ids.map((id) => <div class="srow"><span>{subjects.data?.find((s) => s.id === id)?.name ?? id}</span><Stepper value={f.study_minutes[id] ?? auto[id]} step={15} onChange={(v) => { const n = { ...f.study_minutes, [id]: v }; if (!v) delete n[id]; set({ study_minutes: n }) }} /></div>)}
    <label class="toggle"><span>Gym done</span><input type="checkbox" checked={f.gym_done} onChange={() => set({ gym_done: !f.gym_done })} /><i /></label>
    <Field label="Sleep, in hours"><input type="number" inputMode="decimal" min="0" max="24" step="0.5" placeholder="Not logged yet" value={f.sleep_hours ?? ''} onInput={(e) => { const v = e.currentTarget.value; set({ sleep_hours: v === '' ? null : +v }) }} /></Field>
    <Scale label="Energy" value={f.energy} onChange={(energy) => set({ energy })} />
    <Scale label="Mood" value={f.mood} onChange={(mood) => set({ mood })} />
    <Field label="Note"><textarea rows={2} value={f.notes} onInput={(e) => set({ notes: e.currentTarget.value })} /></Field>
    <button class="btn primary block" disabled={busy || !body} onClick={save}>Save check-in</button>
    <p class="k-links"><button type="button" class="k-txt" onClick={() => { onClose(); go('log') }}>Open the full check-in</button></p>
  </div>}</Sheet>
}
