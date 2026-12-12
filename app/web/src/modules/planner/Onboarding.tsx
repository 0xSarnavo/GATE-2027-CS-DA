import { useEffect, useRef, useState } from 'preact/hooks'
import { setupPlan, ApiError } from '../../api'
import { Segs } from '../../kit'
import { setPrefs } from '../../store'
import { Field, Logo, Seg } from '../../ui'
import { addDays, cx, today } from '../../util'
import { useModules, refreshModules } from '../../modules'

/** What a module is called where the user turns it on or off. */
export const MODULE: Record<string, { name: string; about: string }> = {
  planner: { name: 'Plan', about: 'Today, the weekly plan and the calendar' }, practice: { name: 'Questions and tests', about: 'Past papers, practice, marks per chapter' },
  learn: { name: 'Concepts', about: 'Short explanations, videos, notes' }, review: { name: 'Cards', about: 'Flashcards that come back on the right day' },
  mocks: { name: 'Mock scores', about: 'Your scores and the marks to qualify' }, habits: { name: 'Progress and log', about: 'Charts, the check-in, reminders' },
  insights: { name: 'Doubts and reports', about: 'Ask about what is unclear, read the weekly report' },
}

type Block = { label: string; days: number[]; start: string; end: string }
const val = (e: Event) => (e.target as HTMLInputElement).value
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const TITLES = ['Which papers are you taking?', 'When, and how much?', 'What is already in your week?', 'What do you want in the app?']

export default function Onboarding({ done }: { done: () => void }) {
  const modules = useModules()
  const [step, setStep] = useState(0)
  const [papers, setPapers] = useState<'CS' | 'DA' | 'both'>('both')
  const [startDate, setStart] = useState(today())
  const [examDate, setExam] = useState(() => {
    let year = new Date().getFullYear()
    const firstSaturday = (y: number) => { const first = new Date(Date.UTC(y, 1, 1)); return addDays(`${y}-02-01`, (6 - first.getUTCDay() + 7) % 7) }
    if (firstSaturday(year) <= today()) year++
    return firstSaturday(year)
  })
  const [weekdayHours, setWeekday] = useState(3)
  const [weekendHours, setWeekend] = useState(5)
  const [blocks, setBlocks] = useState<Block[]>([])
  const [breaks, setBreaks] = useState<{ start: string; end: string }[]>([])
  const [selected, setSelected] = useState<string[]>(modules.filter(m => m.enabled).map(m => m.id))
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  const title = useRef<HTMLHeadingElement>(null), first = useRef(true)
  // each step is a new page: start at its top, and let a screen reader start at its title
  useEffect(() => { if (first.current) { first.current = false; return } window.scrollTo(0, 0); title.current?.focus() }, [step])
  const submit = async () => {
    setBusy(true); setError('')
    try {
      await setupPlan({ papers, startDate, examDate, weekdayHours, weekendHours, routineBlocks: blocks.filter(b => b.label.trim()),
        breaks: breaks.filter(b => b.start && b.end), modules: selected })
      setPrefs(papers === 'both' ? { papers } : { papers, paperView: papers })
      await refreshModules(); done()
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Could not create your plan. Check your connection and try again.') }
    finally { setBusy(false) }
  }
  const block = (i: number, p: Partial<Block>) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const pause = (i: number, p: Partial<{ start: string; end: string }>) => setBreaks(breaks.map((x, j) => (j === i ? { ...x, ...p } : x)))
  const datesOk = !!startDate && !!examDate && examDate > startDate && weekdayHours >= 0 && weekendHours >= 0
  return (
    <main class="onboarding page onb">
      <div class="onb-top"><Logo size={44} /><Segs i={step + 1} n={4} label={`Step ${step + 1} of 4`} /></div>
      <h1 class="k-title" ref={title} tabIndex={-1}>{TITLES[step]}</h1>
      {step === 0 && <><Seg value={papers} onChange={setPapers} options={[['CS', 'CS'], ['DA', 'DA'], ['both', 'Both']]} /><p class="k-meta">CS is Computer Science, DA is Data Science and Artificial Intelligence. You can change this later in Settings.</p></>}
      {step === 1 && <><div class="two">
        <Field label="Start date"><input type="date" value={startDate} onInput={e => setStart(val(e))} /></Field>
        <Field label="Exam date"><input type="date" min={addDays(startDate || today(), 1)} value={examDate} onInput={e => setExam(val(e))} /></Field>
        <Field label="Weekday hours"><input type="number" inputMode="decimal" min="0" max="16" step="0.5" value={weekdayHours} onInput={e => setWeekday(+val(e))} /></Field>
        <Field label="Weekend hours"><input type="number" inputMode="decimal" min="0" max="16" step="0.5" value={weekendHours} onInput={e => setWeekend(+val(e))} /></Field>
      </div>{!datesOk && startDate && examDate && <p class="k-meta" role="status">The exam has to be after the start date.</p>}</>}
      {step === 2 && <>
        <p class="k-meta">Optional. The plan keeps clear of fixed hours, such as work or college, and of days off.</p>
        {blocks.map((b, i) => <section class="onb-item" key={i} aria-label={b.label || 'Fixed hours'}>
          <Field label="Name"><input type="text" value={b.label} placeholder="College" onInput={e => block(i, { label: val(e) })} /></Field>
          <div class="two"><Field label="From"><input type="time" value={b.start} onInput={e => block(i, { start: val(e) })} /></Field><Field label="Until"><input type="time" value={b.end} onInput={e => block(i, { end: val(e) })} /></Field></div>
          <div class="onb-days" role="group" aria-label="On these days">{DAYS.map((label, d) => <button type="button" class={cx(b.days.includes(d) && 'on')} aria-pressed={b.days.includes(d)} onClick={() => block(i, { days: b.days.includes(d) ? b.days.filter(v => v !== d) : [...b.days, d] })}>{label}</button>)}</div>
          <p class="k-links"><button type="button" class="k-txt" onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}>Remove these hours</button></p>
        </section>)}
        {breaks.map((b, i) => <section class="onb-item" key={'b' + i} aria-label="Days off">
          <div class="two"><Field label="Days off from"><input type="date" value={b.start} onInput={e => pause(i, { start: val(e) })} /></Field><Field label="Until"><input type="date" min={b.start} value={b.end} onInput={e => pause(i, { end: val(e) })} /></Field></div>
          <p class="k-links"><button type="button" class="k-txt" onClick={() => setBreaks(breaks.filter((_, j) => j !== i))}>Remove these days</button></p>
        </section>)}
        <div class="onb-add"><button type="button" class="btn" onClick={() => setBlocks([...blocks, { label: '', days: [1, 2, 3, 4, 5], start: '09:00', end: '17:00' }])}>Add fixed hours</button>
          <button type="button" class="btn" onClick={() => setBreaks([...breaks, { start: '', end: '' }])}>Add days off</button></div>
      </>}
      {step === 3 && <><div>{modules.filter(m => m.available).map(m => <label class="toggle"><span>{MODULE[m.id]?.name ?? m.id}<span class="k-meta">{MODULE[m.id]?.about}</span></span><input type="checkbox" checked={selected.includes(m.id)} onChange={() => setSelected(selected.includes(m.id) ? selected.filter(x => x !== m.id) : [...selected, m.id])} /><i /></label>)}</div>
        <p class="k-meta">{selected.includes('planner') ? 'You can change this later in Settings.' : 'Turn on Plan to make a study plan.'}</p></>}
      {error && <p class="err" role="alert">{error}</p>}
      <div class="onb-go">{step > 0 && <button type="button" class="btn" onClick={() => setStep(step - 1)}>Back</button>}{step < 3
        ? <button type="button" class="btn primary grow" onClick={() => setStep(step + 1)} disabled={step === 1 && !datesOk}>Continue</button>
        : <button type="button" class="btn primary grow" disabled={busy || !selected.includes('planner')} onClick={submit}>{busy ? 'Making your plan...' : 'Make my plan'}</button>}</div>
    </main>
  )
}
