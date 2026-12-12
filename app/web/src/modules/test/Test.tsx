import { lazy, Suspense } from 'preact/compat'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { createTest, getPapers, getTests, getTopics, getWeak } from '../../api'
import { Blank, Move, Row, Sec, Skeleton } from '../../kit'
import { activePaper, type Paper } from '../../marks'
import { go } from '../../router'
import { usePrefs } from '../../store'
import { cantStart, dur } from '../../tasks'
import type { TestKind, Topic } from '../../types'
import { Field, Header, Seg, Sheet, toast, useLoad } from '../../ui'
import { cx, dayOf, fmtDate } from '../../util'
import { openTests, save } from './saved'

const Runner = lazy(() => import('./Runner'))
const Result = lazy(() => import('./Result'))

/** Test tab: timed, with the exam's own marking. Quick tests, chapter tests, past papers and the full mock. */
export default function Test({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const [a, b] = parts, wait = <main class="page k-flush wait"><Skeleton /></main>
  if (a === 'run' && b) return <Suspense fallback={wait}><Runner key={b} id={b} /></Suspense>
  if (a === 'result' && b) return <Suspense fallback={wait}><Result key={b} id={b} /></Suspense>
  return <TestHome key={query.toString()} query={query} />
}

export const KIND: Record<string, string> = { quick: 'Quick test', topic: 'Chapter test', pyq: 'Past paper', mock: 'Full mock' }
/** "CS2" is "CS paper, session 2", "DA-sample" the sample paper. */
export const paperName = (s = '') => s.replace(/^(CS|DA)(\d)$/, '$1 paper, session $2').replace(/^(CS|DA)$/, '$1 paper').replace('DA-sample', 'DA sample paper')
/** What a test was about, when its kind does not say it: the paper, the subject or the chapter. */
export const about = (kind: string, scope: any, topics: Topic[] = []) => {
  const name = topics.find((t) => t.id === (scope?.topic_id ?? scope?.subject))?.name
  return kind === 'pyq' ? (scope?.year ? `${scope.year}, ${paperName(scope.session ?? scope.paper)}` : `Every ${scope?.paper ?? ''} paper`) : kind === 'mock' ? paperName(scope?.paper ?? 'CS') : scope?.retake_of ? 'The wrong ones again' : name
}
const s = (n: number) => (n === 1 ? '' : 's')

let making: Promise<void> | null = null
/** Makes the test and opens it. A second tap while that is under way does not make another one. `clean`: the address asked for a setup sheet, and Back must not open that again. */
export const begin = (kind: TestKind, scope: Record<string, unknown>, count?: number, clean?: boolean) => (making ??= make(kind, scope, count, clean).finally(() => { making = null }))
async function make(kind: TestKind, scope: Record<string, unknown>, count?: number, clean?: boolean) {
  const t = await createTest(kind, scope, count), n = t.questions.length
  if (t.short) toast(`This test has ${n} question${s(n)}, all there are for it`)
  save(t.id, { a: {}, cur: 0, kind, n, allowed: t.allowed_s, started: Date.now() })
  if (clean) go('test', true)
  go('test/run/' + t.id)
}

type Setup = 'quick' | 'paper' | 'mock'
function TestHome({ query }: { query: URLSearchParams }) {
  const prefs = usePrefs(), ask = query.get('paper'), setup = query.get('setup') as Setup | null
  const topics = useLoad(getTopics, []), tests = useLoad(() => getTests().catch(() => []), [])
  const papers = useLoad(() => getPapers().catch(() => []), []), weak = useLoad(() => getWeak().catch(() => []), [])
  const [sheet, setSheet] = useState<Setup | null>(setup && ['quick', 'paper', 'mock'].includes(setup) ? setup : null)
  // the paper a plan task asks for, else the one being studied; with both, either
  const which: Paper[] = ask === 'CS' || ask === 'DA' ? [ask] : prefs.papers === 'both' ? (activePaper(prefs) === 'DA' ? ['DA', 'CS'] : ['CS', 'DA']) : [prefs.papers]
  const mine = (papers.data ?? []).filter((p) => which.includes(p.paper as Paper))
  const open = useMemo(() => openTests((tests.data ?? []) as any[], Date.now()), [tests.data])
  const on = open.find((t) => t.left), late = open.filter((t) => !t.left)
  const done = ((tests.data ?? []) as any[]).filter((x) => x.submitted_at).slice(0, 5)
  // the Test tab comes back to its last address, and that must not ask for the sheet again
  const close = () => { setSheet(null); if (setup) go('test', true) }
  return (
    <>
      <Header title="Test" />
      <main class="page k-flush tst">
        <div class="k-pad">
          {on ? <Move title={`Carry on: ${KIND[on.kind] ?? 'Test'}`} line={`${on.left >= 60 ? dur(Math.floor(on.left / 60)) : 'Under a minute'} left, ${on.done}${on.n ? ` of ${on.n}` : ''} answered`} to={'test/run/' + on.id} />
            : <Move title="Quick test" line={`10 questions${!weak.data ? '' : weak.data.length ? ' from your weaker chapters' : ' from every subject'}, about 15 min`} onClick={() => setSheet('quick')} />}
        </div>
        <div>
          {late.map((t) => <Row flat name={`${KIND[t.kind] ?? 'Test'}, time is up`} meta={`Your ${t.done} answer${s(t.done)} ${t.done === 1 ? 'is' : 'are'} saved here. Open it to see the result.`} to={'test/run/' + t.id} />)}
          {on && <Row flat name="Quick test" meta="5 to 20 questions with a timer" onClick={() => setSheet('quick')} />}
          <Row flat name="Past paper" meta="A real paper in order, 3 hours" fact={mine.length ? `${mine.length} papers` : undefined} onClick={() => setSheet('paper')} />
          <Row flat name="Full mock" meta="65 questions like the exam, 3 hours" onClick={() => setSheet('mock')} />
          <WarmUp />
          <Row flat name="60-second drill" meta="Number questions against the clock" to="drill" />
          <Row flat name="Past papers by year" meta="One question at a time, no timer" to="browse?by=year" />
        </div>
        {tests.data && (done.length > 0 ? <section>
          <Sec title="Recent results" />
          <div>{done.map((x) => <Row n={Math.round(x.score)} name={`${KIND[x.kind] ?? 'Test'}, ${fmtDate(dayOf(x.submitted_at), { day: 'numeric', month: 'short' })}`} meta={about(x.kind, x.scope, topics.data)} fact={`of ${x.max_score}`} to={'test/result/' + x.id} />)}</div>
        </section> : !open.length && <p class="k-pad k-meta tst-none">No tests yet. A quick test takes about 15 minutes.</p>)}
      </main>
      {sheet === 'quick' && <QuickSheet {...{ query, topics: topics.data ?? [], weak: weak.data?.length ?? 0, preset: setup === 'quick', onClose: close }} />}
      {sheet === 'paper' && <PaperSheet {...{ which, papers: mine, wait: papers.loading, clean: !!setup, onClose: close }} />}
      {sheet === 'mock' && <MockSheet {...{ which, clean: !!setup, onClose: close }} />}
    </>
  )
}

function WarmUp() {
  const [busy, setBusy] = useState(false)
  return <Row flat name="Aptitude warm-up" meta="5 questions" fact={busy ? 'Opening...' : undefined} onClick={() => { if (busy) return; setBusy(true); begin('quick', { subject: 'ga' }, 5).catch((e) => cantStart(e)).finally(() => setBusy(false)) }} />
}

/** "Start test", which waits for the server and says so when it can't reach it. */
function Start({ run }: { run: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return <button type="button" class="btn primary block" disabled={busy} onClick={() => { setBusy(true); run().catch((e) => cantStart(e)).finally(() => setBusy(false)) }}>{busy ? 'Preparing...' : 'Start test'}</button>
}

function QuickSheet({ query, topics, weak, preset, onClose }: { query: URLSearchParams; topics: Topic[]; weak: number; preset: boolean; onClose: () => void }) {
  const asked = Number(query.get('count')), counts = [5, 10, 15, 20]
  if (Number.isInteger(asked) && asked >= 5 && asked <= 65 && !counts.includes(asked)) counts.push(asked)
  const [count, setCount] = useState(counts.includes(asked) ? asked : 10)
  const [pick, setFrom] = useState(query.get('subject') === 'ga' ? 's:ga' : ''), from = pick || (weak ? 'weak' : 'all')
  const roots = topics.filter((t) => !t.parent_id).map((t) => ({ t, own: topics.filter((x) => x.parent_id === t.id && (x.question_count ?? 1) > 0) })).filter((r) => r.own.length)
  const run = () => {
    const id = from.slice(2), extra = preset ? { task_preset: true } : {}
    if (from.startsWith('t:')) return begin(preset ? 'quick' : 'topic', { topic_id: id, ...extra }, count, preset)
    return begin('quick', { ...(from === 'weak' ? { weak: true } : from === 'all' ? {} : { subject: id }), ...extra }, count, preset)
  }
  // a chapter test is always 10 questions
  const fixed = from.startsWith('t:') && !preset
  return (
    <Sheet title="Quick test" onClose={onClose}>
      <Field label="Questions from"><select value={from} onChange={(e) => setFrom(e.currentTarget.value)}>
        {weak > 0 && <option value="weak">My weaker chapters ({weak})</option>}
        <option value="all">Every subject</option>
        {roots.map(({ t, own }) => <optgroup label={t.name}><option value={'s:' + t.id}>All of {t.name}</option>{own.map((x) => <option value={'t:' + x.id}>{x.name}</option>)}</optgroup>)}
      </select></Field>
      {!fixed && <div class="field"><span id="tst-n">How many</span><div class="tst-n" role="group" aria-labelledby="tst-n">
        {counts.map((n) => <button type="button" class={cx(n === count && 'on')} aria-pressed={n === count} onClick={() => setCount(n)}>{n}</button>)}
      </div></div>}
      <p class="k-meta">{fixed ? '10 questions. ' : ''}The clock gives 90 seconds for a 1-mark question and 3 minutes for a 2-mark one. Marks are counted as in the exam.</p>
      <Start run={run} />
    </Sheet>
  )
}

const PickPaper = ({ which, paper, set }: { which: Paper[]; paper: Paper; set: (p: Paper) => void }) =>
  which.length > 1 ? <Seg value={paper} onChange={set} options={which.map((p) => [p, `${p} paper`])} /> : null

type PaperRow = { year: number; paper: string; session: string; n: number }
function PaperSheet({ which, papers, wait, clean, onClose }: { which: Paper[]; papers: PaperRow[]; wait: boolean; clean: boolean; onClose: () => void }) {
  const [paper, setPaper] = useState(which[0]), [key, setKey] = useState('')
  const list = papers.filter((p) => p.paper === paper), of = (p: PaperRow) => `${p.year}|${p.session}`
  const one = key === 'all' ? null : list.find((p) => of(p) === key) ?? list[0], total = list.reduce((n, p) => n + p.n, 0)
  useEffect(() => { setKey('') }, [paper])
  const opts = (xs: PaperRow[]) => xs.map((p) => <option value={of(p)}>{p.year}, {paperName(p.session)}</option>)
  return (
    <Sheet title="Past paper" onClose={onClose}>
      {wait ? <Skeleton kind="text" rows={3} /> : <>
        <PickPaper {...{ which, paper, set: setPaper }} />
        {!list.length ? <Blank>No {paper} papers here yet.</Blank> : <>
          <Field label="Which paper"><select value={one ? of(one) : 'all'} onChange={(e) => setKey(e.currentTarget.value)}>
            {list.some((p) => p.year < 2017) ? <><optgroup label="2017 onwards">{opts(list.filter((p) => p.year >= 2017))}</optgroup><optgroup label="Before 2017, an older pattern">{opts(list.filter((p) => p.year < 2017))}</optgroup></> : opts(list)}
            {list.length > 1 && <option value="all">All {list.length} papers in one go</option>}
          </select></Field>
          <p class="k-meta">{one ? `${one.n} questions in the order of the paper, 3 hours.` : `${total} questions, ${list.length * 3} hours in all.`} You can leave and come back, but the clock keeps running.</p>
          <Start run={() => begin('pyq', one ? { year: one.year, paper, session: one.session } : { paper }, undefined, clean)} />
        </>}
      </>}
    </Sheet>
  )
}

function MockSheet({ which, clean, onClose }: { which: Paper[]; clean: boolean; onClose: () => void }) {
  const [paper, setPaper] = useState(which[0])
  return (
    <Sheet title="Full mock" onClose={onClose}>
      <PickPaper {...{ which, paper, set: setPaper }} />
      <p class="k-meta">{which.length === 1 && `${paper} paper. `}10 aptitude and 55 subject questions, weighted like the real exam. 3 hours, with the on-screen calculator.</p>
      <Start run={() => begin('mock', { paper }, undefined, clean)} />
    </Sheet>
  )
}
