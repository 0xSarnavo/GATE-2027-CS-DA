import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { useActiveStudy } from '../../active-time'
import { ApiError, getTest, getTopics, patchCache, submitTest } from '../../api'
import { Blank, LoadError, Skeleton } from '../../kit'
import { Md } from '../../md'
import { exit, go, useLayer } from '../../router'
import { useOnScreen } from '../../on-screen'
import type { Q, Topic } from '../../types'
import { Header, Icon, Seg, Sheet, toast, useLoad } from '../../ui'
import { cx, mmss } from '../../util'
import { typeName } from '../practice/Practice'
import { Go } from '../syllabus/data'
import { Calculator } from './Calculator'
import { blank, countStates, forget, given, isNumber, left, number, read, save, stateOf, type Ans, type Saved, type State } from './saved'
import { KIND, paperName } from './Test'

type Loaded = Awaited<ReturnType<typeof getTest>> & { started_at?: string }
const focus = (el: HTMLElement | null) => { el?.focus({ preventScroll: true }) }
const marking = (q: Q) => (q.type === 'MCQ' ? `A wrong answer costs ${q.marks === 2 ? '2/3' : '1/3'}.` : 'A wrong answer costs nothing.')

export default function Runner({ id }: { id: string }) {
  const t = useLoad(() => getTest(id), [id]), topics = useLoad(() => getTopics().catch(() => []), [])
  const over = !!t.data?.submitted_at, gone = /not found/i.test(t.error)
  useEffect(() => { if (over) { forget(id); go('test/result/' + id, true) } else if (gone) forget(id) }, [over, gone])
  if (!t.data || !topics.data || over) return <><Header title="Test" mid={<span />} /><main class="page k-flush">
    {gone ? <Blank action={<Go to="test">Open Test</Go>}>This test is not here any more.</Blank> : t.error ? <LoadError error={t.error} retry={t.reload} /> : <Skeleton kind="text" rows={5} />}
  </main></>
  return <Exam id={id} t={t.data} topics={topics.data} />
}

const SAY: Record<State, string> = { nv: 'Not visited', na: 'Not answered', a: 'Answered', m: 'Marked for review', am: 'Answered and marked, will be counted' }
/** The exam's own five shapes: a square, a tag pointing down, one pointing up, a circle, a circle with a tick. */
const Shape = ({ s, n }: { s: State; n: number }) => <span class={'ex-s ' + s}><i>{n}</i>{s === 'am' && <Icon.check size={10} />}</span>
const Counts = ({ c }: { c: Record<State, number> }) => <ul class="ex-key">{(['a', 'na', 'm', 'nv', 'am'] as const).map((s) => <li><Shape s={s} n={c[s]} />{SAY[s]}</li>)}</ul>

function Exam({ id, t, topics }: { id: string; t: Loaded; topics: Topic[] }) {
  const qs = t.questions, gate = t.kind === 'mock' || t.kind === 'pyq'
  // the answers live in one place that is written at once, so no tap can be overtaken by the next
  const box = useRef<Saved>()
  box.current ??= { kind: t.kind, n: qs.length, allowed: t.allowed_s, started: Date.parse(t.started_at ?? '') || Date.now(), ...(read(id) ?? { a: {}, cur: 0 }) }
  const me = box.current, cur = me.cur = Math.min(Math.max(0, me.cur), qs.length - 1), q = qs[cur]
  const [, draw] = useState(0)
  const keep = () => { save(id, me); draw((n) => n + 1) }
  const of = (qid: string): Ans => me.a[qid] ?? blank()
  const put = (patch: Partial<Ans>, qid = q.id) => { me.a = { ...me.a, [qid]: { ...of(qid), visited: true, ...patch } }; keep() }
  const a = of(q.id)

  // ---------- time ----------
  const rest = left(me.started!, t.allowed_s, Date.now()), up = rest <= 0, low = rest < 300 && t.allowed_s > 600
  useEffect(() => { const i = setInterval(() => draw((n) => n + 1), 1000); return () => clearInterval(i) }, [])
  useEffect(() => { if (low && rest > 240) toast('5 minutes left') }, [low])
  // the clock of the test runs on while the phone is locked, as in the exam; the time of a question does not
  const watch = useOnScreen(), sent = useRef(false), away = useRef(false)
  /** Adds the seconds spent here to the question. */
  const clock = () => { const here = qs[me.cur].id, was = of(here); me.a = { ...me.a, [here]: { ...was, t: was.t + watch.take() } } }
  useEffect(() => {
    put({}) // the first question counts as visited, and the test is now kept on this device
    const f = () => { if (!sent.current) { clock(); save(id, me) } }
    addEventListener('pagehide', f); document.addEventListener('visibilitychange', f)
    return () => { f(); removeEventListener('pagehide', f); document.removeEventListener('visibilitychange', f) }
  }, [])
  useActiveStudy(q.topic_id)

  // ---------- moving ----------
  const [sheet, setSheet] = useState<'list' | 'end' | 'leave' | null>(null), [calc, setCalc] = useState(false), [zoom, setZoom] = useState('')
  const [leaving, setLeaving] = useState(false), [ignored, setIgnored] = useState(0)
  const goTo = (i: number) => { if (i < 0 || i >= qs.length) return; clock(); me.cur = i; put({}, qs[i].id); window.scrollTo(0, 0); setZoom('') }
  // Back asks first: the test sits under a layer, so the first Back lands here and not on the screen before. While the answers are being sent it does nothing
  useLayer(sheet !== 'leave' && !leaving, () => { if (away.current) return; if (sent.current) setIgnored((n) => n + 1); else setSheet('leave') }, ignored)
  useLayer(calc, () => setCalc(false))
  useLayer(!!zoom, () => setZoom(''))
  useEffect(() => {
    if (!zoom) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setZoom('') }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [!!zoom])

  // ---------- handing in ----------
  const [busy, setBusy] = useState(false), [fail, setFail] = useState({ n: 0, why: '' })
  const send = async () => {
    if (sent.current) return
    sent.current = true; setBusy(true); clock(); save(id, me)
    const answers = qs.map((x) => ({ question_id: x.id, given_answer: given(x, me.a[x.id]) || null, time_s: me.a[x.id]?.t ?? 0, marked: !!me.a[x.id]?.marked }))
    try {
      const r = await submitTest(id, answers, t.allowed_s - left(me.started!, t.allowed_s, Date.now()))
      await patchCache('/tests/' + id, (v: any) => ({ ...v, submitted_at: new Date().toISOString(), result: r })) // the result opens even if the connection goes now
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 409)) {
        sent.current = false; setBusy(false)
        setFail((f) => ({ n: f.n + 1, why: e instanceof ApiError ? e.message.replace(/\.?$/, '.') : '' })); return
      }
      // 409: an earlier try did arrive, only its answer got lost on the way. The copy here has to know that the test is over
      await patchCache('/tests/' + id, (v: any) => ({ ...v, submitted_at: v.submitted_at ?? new Date().toISOString() }))
    }
    end(); go('test/result/' + id, true)
  }
  const end = () => { sent.current = away.current = true; forget(id) }
  useEffect(() => {
    if (!up) return
    setSheet(null); setCalc(false); setZoom('')
    if (qs.some((x) => given(x, me.a[x.id]))) void send()
    else { end(); toast('Time is up. There was no answer to hand in.'); exit(() => go('test')) } // an empty test would only put a zero in the scores
  }, [up])
  // time is up and they did not get through: again every 20 seconds, and as soon as there is a connection
  useEffect(() => {
    if (!up || !fail.n) return
    const f = () => void send(), i = setTimeout(f, 20_000)
    addEventListener('online', f); return () => { clearTimeout(i); removeEventListener('online', f) }
  }, [up, fail.n])
  const notSent = fail.n > 0 && !busy && <p class="ex-fail" role="alert"><b>Not sent yet.</b> {fail.why || 'You may be offline.'} Your answers are saved on this device{up ? ' and go by themselves once there is a connection' : ''}.</p>

  // ---------- sections ----------
  const list = useMemo(() => {
    const top = new Map(topics.map((x) => [x.id, x.subject_id ?? x.id])), paper = t.scope?.paper ?? 'CS'
    return qs.map((x) => ({ ga: (top.get(x.topic_id) ?? x.topic_id.split('.')[0]) === 'ga', of: t.kind === 'pyq' && !t.scope?.year ? `${x.year}, ${paperName(x.session || x.paper)}` : '', subject: `${paper} subjects` }))
  }, [topics])
  const sec = list[cur].ga, last = useRef(new Map<boolean, number>()); last.current.set(sec, cur)
  /** Questions in the order of the test, cut where the section or the paper changes. */
  const parts = useMemo(() => list.reduce<{ name: string; at: number[] }[]>((out, x, i) => {
    const p = list[i - 1]
    if (!p || (gate && p.ga !== x.ga) || p.of !== x.of) out.push({ name: gate ? [x.of, x.ga ? 'General Aptitude' : x.subject].filter(Boolean).join(', ') : '', at: [] })
    out[out.length - 1].at.push(i); return out
  }, []), [list])
  const jump = (ga: boolean) => {
    if (ga === sec) return
    const was = last.current.get(ga), same = (i: number) => list[i].ga === ga && list[i].of === list[cur].of
    goTo(was !== undefined && same(was) ? was : list.findIndex((_, i) => same(i)))
  }

  const c = countStates(qs, me.a), open = c.na + c.nv + c.m, final = cur === qs.length - 1
  const imgs = q.images.filter((x) => !/^https?:/.test(x)), figs = q.images.filter((x) => /^https?:/.test(x)), shot = imgs.length > 0
  const keys = q.options.length ? q.options.map((o) => o.key) : ['A', 'B', 'C', 'D'], one = q.type === 'MCQ'
  const pick = (k: string) => { const now = of(q.id).sel; put({ sel: one ? [k] : now.includes(k) ? now.filter((x) => x !== k) : [...now, k] }) }
  // arrow keys only move along the options here: an answer changes when it is pressed, not in passing
  const walk = (e: KeyboardEvent) => {
    const d = /^Arrow(Down|Right)$/.test(e.key) ? 1 : /^Arrow(Up|Left)$/.test(e.key) ? -1 : 0, all = [...(e.currentTarget as HTMLElement).querySelectorAll('button')], at = all.indexOf(e.target as HTMLButtonElement)
    if (d && at >= 0 && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); all[(at + d + all.length) % all.length].focus() }
  }
  // the clock draws this screen every second; the question itself only when it or its answer changes
  const body = useMemo(() => <>
    {imgs.map((src) => <button class="zoomwrap" aria-label="Open the question full screen" onClick={() => setZoom(src)}><img class="qimg" src={src} alt={`Question ${cur + 1}`} /><small>Tap to zoom</small></button>)}
    {!shot && <Md text={q.stem} class="stem" />}
    {figs.map((src) => <Figure key={src} src={src} />)}
    {shot && q.stem && !q.garbled && <details class="textver"><summary>Text version</summary><Md text={q.stem} class="stem" />{q.options.map((o) => <div><b>{o.key}.</b> <Md text={o.text} /></div>)}</details>}

    {q.type === 'NAT' ? (
      <div class="nat">
        <label for="nat">Your answer (a number)</label>
        <input id="nat" type="text" inputMode={gate ? 'none' : 'decimal'} autocomplete="off" value={a.nat} placeholder="e.g. 12.5" aria-describedby="nat-say" onInput={(e) => { const v = number(e.currentTarget.value); e.currentTarget.value = v; put({ nat: v }) }} />
        <p id="nat-say" class="k-meta" aria-live="polite">{isNumber(a.nat) ? '' : 'This is not a number yet.'}</p>
        {gate && <div class="ex-pad" role="group" aria-label="Number keys">
          {['7', '8', '9', '<', '4', '5', '6', '-', '1', '2', '3', '.', '0'].map((d) => <button class="ex-k" aria-label={PAD[d]} onClick={() => { const now = of(q.id).nat; put({ nat: d === '<' ? now.slice(0, -1) : now + d }) }}>{d === '-' ? '−' : d === '<' ? '⌫' : d}</button>)}
        </div>}
      </div>
    ) : (
      <div class={cx('opts', shot && 'keys')} role={one ? 'radiogroup' : 'group'} aria-label="Options" onKeyDown={walk}>
        {keys.map((k, i) => {
          const o = q.options.find((x) => x.key === k), on = a.sel.includes(k)
          return <button class={cx('opt', on && 'on')} role={one ? 'radio' : 'checkbox'} aria-checked={on} tabIndex={!one || on || (!a.sel.length && !i) ? 0 : -1} onClick={() => pick(k)}><span class="k">{k}</span>{!shot && o && <Md text={o.text} />}</button>
        })}
        {!one && <small class="muted">Select all that apply.</small>}
      </div>
    )}
  </>, [q, a])
  const title = KIND[t.kind] ?? 'Test'

  if (up) return <>
    <Header mid={<Clock s={0} low />} />
    <main class="page k-flush"><div class="k-pad ex-up">
      <h1 class="k-title">Time is up</h1>
      {notSent || <p role="status">Sending your answers.</p>}
      {fail.n > 0 && <button class="btn primary block" disabled={busy} onClick={send}>{busy ? 'Sending...' : 'Send again'}</button>}
    </div></main>
    {sheet === 'leave' && <Sheet title="Leave for now?" onClose={() => setSheet(null)}>
      <p>Your answers are saved on this device. Open Test later to send them.</p>
      <div class="ex-do"><button class="btn primary block" onClick={() => setSheet(null)}>Stay here</button><button class="btn block" onClick={() => { setLeaving(true); exit(() => go('test')) }}>Leave</button></div>
    </Sheet>}
  </>

  return (
    <>
      <Header title={title}
        mid={<Clock s={rest} low={low} />}
        right={<>
          <button class="icon-btn" aria-label="Calculator" aria-pressed={calc} onClick={() => setCalc(!calc)}><Icon.calc /></button>
          <button class="icon-btn" aria-label="All questions" aria-haspopup="dialog" onClick={() => { setCalc(false); setSheet('list') }}><Icon.grid /></button>
        </>} />
      <main key={q.id} class={cx('page q ex', calc && 'ex-calc-on')}>
        {gate && <div class="ex-sec"><Seg value={sec ? 'ga' : 'own'} onChange={(v) => jump(v === 'ga')} options={[['ga', 'General Aptitude'], ['own', list[0].subject]]} /></div>}
        <p class="qmeta">{`Question ${cur + 1} of ${qs.length}. ${typeName(q.type)}, ${q.marks} mark${q.marks > 1 ? 's' : ''}. ${marking(q)}${a.marked ? ' Marked for review.' : ''}`}</p>
        {body}
      </main>
      <div class="actionbar ex-bar">
        <div class="k-links">
          <button class="k-txt" onClick={() => { put({ marked: true }); if (final) toast('Marked for review'); else goTo(cur + 1) }}>{final ? 'Mark for review' : 'Mark for review & next'}</button>
          <button class="k-txt" onClick={() => put({ sel: [], nat: '' })}>Clear response</button>
        </div>
        <div class="ex-move">
          <button class="btn" disabled={!cur} onClick={() => goTo(cur - 1)}>Previous</button>
          {final ? <button class="btn primary grow" onClick={() => { clock(); keep(); setSheet('end') }}>Submit test</button>
            : <button class="btn primary grow" onClick={() => { put({ marked: false }); goTo(cur + 1) }}>Save &amp; next</button>}
        </div>
      </div>
      {calc && <Calculator onClose={() => setCalc(false)} />}
      {sheet === 'leave' && (
        <Sheet title="Leave the test?" onClose={() => setSheet(null)}>
          <p>Your answers are saved on this device, and Test shows where to carry on. The clock keeps running: {mmss(rest)} left.</p>
          <div class="ex-do">
            <button class="btn primary block" onClick={() => setSheet(null)}>Keep going</button>
            <button class="btn block" onClick={() => { setLeaving(true); exit(() => go('test')) }}>Leave test</button>
          </div>
        </Sheet>
      )}
      {sheet === 'list' && (
        <Sheet title="All questions" onClose={() => setSheet(null)}>
          <Counts c={c} />
          {parts.map((p) => <section>{p.name && <h3>{p.name}</h3>}
            <div class="ex-grid">{p.at.map((i) => { const s = stateOf(qs[i], me.a[qs[i].id]); return <button class={cx(i === cur && 'cur')} aria-label={`Question ${i + 1}, ${SAY[s].toLowerCase()}`} aria-current={i === cur || undefined} onClick={() => { setSheet(null); goTo(i) }}><Shape s={s} n={i + 1} /></button> })}</div>
          </section>)}
          <button class="btn block" onClick={() => { clock(); setSheet('end') }}>Submit test</button>
        </Sheet>
      )}
      {sheet === 'end' && (
        <Sheet title="Submit this test?" onClose={() => { if (!busy) setSheet(null) }}>
          <p>{open ? `${open} unanswered.` : 'Every question has an answer.'} You cannot change answers after this.</p>
          <Counts c={c} />
          {notSent}
          <div class="ex-do">
            <button class="btn primary block" disabled={busy} onClick={send}>{busy ? 'Submitting...' : fail.n ? 'Submit again' : 'Submit test'}</button>
            <button class="btn block" disabled={busy} onClick={() => setSheet(null)}>Keep working</button>
          </div>
        </Sheet>
      )}
      {zoom && <div class="lightbox" onClick={() => setZoom('')}><button class="btn sm close" ref={focus}>Close</button><div class="lb-scroll" onClick={(e) => e.stopPropagation()}><img src={zoom} alt={`Question ${cur + 1}, zoomed`} /></div></div>}
    </>
  )
}

const PAD: Record<string, string> = { '<': 'Delete the last digit', '-': 'Minus', '.': 'Point' }
/** "12:40 left". Figures of one width, so it does not twitch, but not the colon, which this font then draws far too wide. */
const Clock = ({ s, low }: { s: number; low?: boolean }) => { const [m, sec] = mmss(s).split(':'); return <span class={cx('ex-time', low && 'low')} role="timer" aria-label={`Time left ${mmss(s)}`}><b><span>{m}</span>:<span>{sec}</span></b> left</span> }

/** A drawing from another site, which may not answer. */
function Figure({ src }: { src: string }) {
  const [bad, setBad] = useState(false)
  return bad ? <p class="k-meta ex-fig">The figure of this question could not be loaded.</p> : <img class="qimg remote" src={src} referrerpolicy="no-referrer" alt="Figure" onError={() => setBad(true)} />
}
