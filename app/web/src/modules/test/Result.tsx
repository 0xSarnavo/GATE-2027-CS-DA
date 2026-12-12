import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { addTasks, getStrategy, getTest, getTopics, isQueued, patchAttempt } from '../../api'
import { Blank, Box, LoadError, Move, Row, Sec, Skeleton } from '../../kit'
import { setQueue, startSession } from '../../queue'
import { go } from '../../router'
import { cantStart, dur } from '../../tasks'
import type { ErrorType } from '../../types'
import { Header, Icon, Sheet, toast, useLoad } from '../../ui'
import { addDays, mmss, today } from '../../util'
import { moduleEnabled } from '../index'
import { about, begin, KIND } from './Test'

const ERRORS: [ErrorType, string, string][] = [['concept', 'Concept', 'I did not know the idea'], ['calculation', 'Calculation', 'Right method, a slip in the working'], ['reading', 'Misread', 'I read the question wrong'], ['time', 'Time', 'I was rushing'], ['guess', 'Guess', 'I did not really know']]
const r1 = (n: number) => Math.round(n * 10) / 10, r2 = (n: number) => Math.round(n * 100) / 100
const s = (n: number) => (n === 1 ? '' : 's')
/** 12:40, and "2 h 53 min" from an hour on. */
const long = (sec: number) => (sec < 3600 ? mmss(sec) : dur(Math.round(sec / 60)))
const letters = (a: string | null) => (a ?? '').replace(/,/g, ', ').replace(/\.\./g, ' to ').replace(/\|/g, ' or ')
const PART: Record<string, string> = { GA: 'General Aptitude', '1-mark': '1-mark questions', '2-mark': '2-mark questions' }

/** A row that opens in place. */
const Fold = ({ name, fact, children }: { name: string; fact?: string; children: ComponentChildren }) => (
  <details class="rs-fold"><summary class="k-row flat"><span class="k-b"><b>{name}</b></span><span class="k-r">{fact && <span>{fact}</span>}<span class="k-chev"><Icon.chev size={16} /></span></span></summary>{children}</details>
)

export default function Result({ id }: { id: string }) {
  const t = useLoad(() => getTest(id), [id]), topics = useLoad(() => getTopics().catch(() => []), [])
  const strategy = useLoad(() => getStrategy(id).catch(() => null), [id])
  const [why, setWhy] = useState<Record<string, ErrorType>>({}), [ask, setAsk] = useState<{ pos: number; attempt: string } | null>(null)
  const [added, setAdded] = useState(false), [busy, setBusy] = useState(false), [all, setAll] = useState(false)
  const res = t.data?.result, over = !!t.data?.submitted_at, open = !!t.data && !res && !over, wait = over && !res
  useEffect(() => { if (open) go('test/run/' + id, true) }, [open])
  useEffect(() => { if (!wait) return; addEventListener('online', t.reload); return () => removeEventListener('online', t.reload) }, [wait])
  if (wait) return <><Header title="Result" mid={<span />} /><main class="page k-flush"><Blank action={<button type="button" class="btn" onClick={t.reload}>Try again</button>}>This test is handed in. Connect to see the result.</Blank></main></>
  if (!res || !t.data) return <><Header title="Result" mid={<span />} /><main class="page k-flush">{t.error && !t.data ? <LoadError error={t.error} retry={t.reload} /> : <Skeleton kind="text" rows={5} />}</main></>

  // the stored result does not say its kind, the test does
  const type = t.data.kind, kind = KIND[type] ?? 'Test', what = about(type, t.data.scope, topics.data), here = 'test/result/' + id
  const wrong = res.per_question.filter((p) => p.correct === false), blank = res.per_question.filter((p) => p.correct !== true && p.given_answer === null), both = [...wrong, ...blank].sort((a, b) => a.pos - b.pos)
  const name = (tid: string) => topics.data?.find((x) => x.id === tid)?.name ?? tid
  const open1 = (ids: string[], label: string) => { startSession(ids, label, here); go('q/' + ids[0]) }
  const exam = type === 'mock' || type === 'pyq', plan = exam && strategy.data, many = wrong.length > 6 && !all
  const addToPlan = async () => {
    if (added || busy) return
    setBusy(true)
    try {
      // in one request, so that it is all of them or none
      const tasks = res.weak.slice(0, 3).map((w, i) => ({ date: addDays(today(), 1 + i), title: `Revise ${w.name} (from your ${kind.toLowerCase()})`, type: 'revision', topic_id: w.id, est_minutes: 30, priority: 2 }))
      const r = await addTasks(tasks)
      setAdded(true); toast(isQueued(r) ? 'Saved offline, will sync' : `${tasks.length} task${s(tasks.length)} added to your plan`)
    } catch (e: any) { toast(e?.message || 'Could not add it. Is the day inside your plan?') }
    setBusy(false)
  }
  const note = (v: ErrorType) => {
    const { attempt } = ask!, was = why[attempt], set = (v: ErrorType) => setWhy((w) => ({ ...w, [attempt]: v }))
    setAsk(null); set(v)
    patchAttempt(attempt, { error_type: v }).then((r) => { if (isQueued(r)) toast('Saved offline, will sync') }).catch(() => { set(was); toast('Could not save the reason. Try again.') })
  }
  const k3 = Math.min(3, res.weak.length)
  return (
    <>
      <Header mid={<span />} />
      <main class="page k-flush rs">
        <div class="k-pad">
          <h1 class="k-title">{kind} result</h1>
          {what && <p class="k-meta">{what}</p>}
          <p class="rs-score"><span class="k-display">{r2(res.score)}</span> <b>of {res.max_score}</b></p>
          <p class="rs-sum">Right {res.correct}, wrong {res.wrong}, left {res.unattempted}. {long(res.duration_s)}.</p>
          {wrong.length > 0 ? <Move title="Review answers" line={`The ${wrong.length === 1 ? 'one' : wrong.length} you got wrong, with the solution${s(wrong.length)}`} onClick={() => open1(wrong.map((p) => p.question_id), 'Review answers')} />
            : blank.length > 0 ? <Move title={`Try the ${blank.length} you left`} line="One at a time, no timer" onClick={() => open1(blank.map((p) => p.question_id), 'Try what you left')} />
            : <Move title="Back to Test" line="Every answer was right" to="test" />}
        </div>

        {res.by_subject.length > 1 && <section>
          <Sec title="By subject" fact="marks" />
          <div class="rs-marks">{res.by_subject.map((x) => <Row n={r1(x.score)} name={x.name} fact={`of ${x.max}`} />)}</div>
        </section>}

        {res.weak.length > 0 && <section>
          <Sec title="Go over these first" />
          <div>{res.weak.map((w) => <Row flat name={w.name} meta={`${w.correct} of ${w.total} right`} fact={`${r1(w.lost ?? w.max - w.score)} mark${s(r1(w.lost ?? w.max - w.score))}`} to={'syllabus/' + w.id} />)}</div>
        </section>}

        {wrong.length > 0 && <section>
          <Sec title="What went wrong?" fact="Saved in Mistakes" />
          <div>
            {(many ? wrong.slice(0, 5) : wrong).map((p) => <Row gut={<Box n={p.pos} label={`Question ${p.pos}`} />} name={name(p.topic_id)} meta={`Yours ${letters(p.given_answer)}, correct ${letters(p.correct_answer)}`}
              onClick={() => { setQueue([p.question_id]); go('q/' + p.question_id) }}
              control={p.attempt_id ? <button type="button" class="k-txt" aria-haspopup="dialog" aria-label={`Reason for question ${p.pos}${why[p.attempt_id] ? `: ${why[p.attempt_id]}` : ''}`} onClick={() => setAsk({ pos: p.pos, attempt: p.attempt_id! })}>{ERRORS.find(([v]) => v === why[p.attempt_id!])?.[1] ?? 'Reason'}</button> : undefined} />)}
            {many && <Row flat name={`Show all ${wrong.length}`} onClick={() => setAll(true)} />}
          </div>
        </section>}

        {both.length > 0 && <section>
          <Sec title="What next" />
          <div>
            {blank.length > 0 && wrong.length > 0 && <Row flat name="Practise these" meta={`${Math.min(12, both.length)} question${s(both.length)} you got wrong or left, no timer`} onClick={() => open1(both.slice(0, 12).map((p) => p.question_id), 'Practise these')} />}
            {!exam && <Row flat name="Retake the wrong ones" meta={`${both.length} question${s(both.length)} as a new timed test`} onClick={() => { if (busy) return; setBusy(true); begin('topic', { retake_of: id }).catch((e) => cantStart(e)).finally(() => setBusy(false)) }} />}
            {k3 > 0 && moduleEnabled('planner') && (added ? <Row flat name="Added to your plan" meta={`${k3} task${s(k3)} from tomorrow on`} to="plan" /> : <Row flat name="Add to plan" meta={`30 min each for the first ${k3 === 1 ? 'chapter' : `${k3} chapters`} above, one a day from tomorrow`} onClick={addToPlan} />)}
          </div>
        </section>}

        {plan && <section>
          <Sec title="Mock strategy" />
          <div>
            <Row flat name="Wrong answers cost" fact={`${plan.negative_marks_lost} mark${s(plan.negative_marks_lost)}`} />
            {plan.guesses > 0 && <Row flat name="Marked as a guess" fact={`${plan.guesses}${plan.guess_accuracy !== null ? `, ${Math.round(plan.guess_accuracy * 100)}% right` : ''}`} />}
            <Row flat name="Try this order" meta={`${plan.suggested_attempt_order.map((x: string) => PART[x] ?? x).join(', then ')}.`} />
            {plan.skip_candidates.length > 0 && <Row flat name="Leave these sooner" meta={`Question${s(plan.skip_candidates.length)} ${plan.skip_candidates.map((x: any) => x.pos).join(', ')} took more than twice your usual time and ended wrong.`} />}
          </div>
          <Sec title="Where the time went" />
          <div>{plan.sections.filter((x: any) => x.questions).map((x: any) => <Row flat name={PART[x.name] ?? x.name} meta={`${r1(x.marks)} of ${x.max_marks} marks`} fact={dur(Math.round(x.time_s / 60))} />)}</div>
          <Sec title="Slowest questions" />
          <div>{plan.slowest.slice(0, 5).map((x: any) => <Row gut={<Box n={x.pos} label={`Question ${x.pos}`} />} name={name(x.topic_id)} meta={`${x.marks} mark${s(x.marks)}, ${x.correct === null ? 'left' : x.correct ? 'right' : 'wrong'}`} fact={mmss(x.time_s ?? 0)} />)}
            <Fold name="Time for every question"><ol class="rs-times">{plan.per_question.map((x: any) => <li><b>{x.pos}</b> {mmss(x.time_s ?? 0)}<span class="k-meta">{x.marks} mark{s(x.marks)}</span></li>)}</ol></Fold>
          </div>
        </section>}

        <section>
          <Fold name="By chapter" fact={`${res.by_chapter.length} chapter${s(res.by_chapter.length)}`}><div class="rs-in">{res.by_chapter.map((c) => <Row flat name={c.name} fact={`${c.correct} of ${c.total} right`} to={'syllabus/' + c.id} />)}</div></Fold>
        </section>
      </main>
      {ask && <Sheet title={`What went wrong in question ${ask.pos}?`} onClose={() => setAsk(null)}><div>{ERRORS.map(([v, l, say]) => <Row flat name={l} meta={say} sel={why[ask.attempt] === v} onClick={() => note(v)} />)}</div></Sheet>}
    </>
  )
}
