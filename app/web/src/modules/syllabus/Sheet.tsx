import { useState } from 'preact/hooks'
import { Cells, MarksRow, Move, Row, Sec, type Cell } from '../../kit'
import { stateOf, why } from '../../marks'
import { go } from '../../router'
import { setPrefs, usePrefs } from '../../store'
import type { Topic } from '../../types'
import { Seg, toast } from '../../ui'
import { moduleEnabled } from '../index'
import { chapterStep, type Step } from './continue'
import { Txt, type Syl } from './data'

const PAPERS: Record<'CS' | 'DA', string> = { CS: 'Averages from 15 papers, 2017 to 2026.', DA: 'Averages from only 3 papers, 2024 to 2026, so treat the sizes as a rough guide.' }
const LEGEND: [Cell, string][] = [['', 'Not started'], ['half', 'Started, less than a mark so far'], ['on', 'Covered: you got enough of its questions right'], ['stale', 'Covered more than 3 weeks ago, worth checking again'], ['next', 'Where the orange button takes you']]

/** The one orange action. A concept is a link; anything that has to line up questions first is a button. */
export function StepMove({ step, title, line }: { step: Step; title?: string; line?: string }) {
  const [busy, setBusy] = useState(false)
  const run = () => { setBusy(true); step.run().catch((e) => toast(/fetch|network|offline|timeout/i.test(e?.message ?? '') ? 'You may be offline. Connect to start this.' : e?.message || 'Could not open it. Try again.')).finally(() => setBusy(false)) }
  return <div class="k-pad syl-move"><Move title={<Txt s={title ?? step.title} />} line={line ?? step.line} to={step.to} onClick={step.to ? undefined : run} disabled={busy} /></div>
}

/** "Start Memory" / "Continue Memory", for a chapter inside the sheet or a subject. */
export const ChapterMove = ({ d, ch, paper }: { d: Syl; ch: Topic; paper: 'CS' | 'DA' }) => {
  const step = chapterStep(ch, d.concepts(ch.id), d.read) ?? { title: '', line: '', to: 'syllabus/' + ch.id, run: async () => go('syllabus/' + ch.id) }
  return <StepMove step={step} title={`${stateOf(ch) === 'new' ? 'Start' : 'Continue'} ${ch.name}`} line={why(ch, paper, d.weightage)} />
}
export const Mixed = ({ scope, n, title = 'Mixed practice', line }: { scope: Record<string, unknown>; n: number; title?: string; line: string }) => (
  <StepMove step={{ title, line, run: async () => (await import('../test/Test')).begin('quick', scope, n) }} />
)

/** CS / DA, only for someone taking both. */
export function PaperSwitch({ from }: { from?: string }) {
  const { papers, paperView } = usePrefs()
  if (papers !== 'both') return null
  return <div class="k-pad syl-paper"><Seg value={paperView} options={[['CS', 'CS paper'], ['DA', 'DA paper']]} onChange={(p) => { setPrefs({ paperView: p }); if (from) go(from, true) }} /></div>
}

/** The paper: one row per subject, one cell per mark. `marker` is the subject the orange action leads into, `sel` the open one. */
export function PaperRows({ d, marker, sel }: { d: Syl; marker?: string; sel?: string }) {
  const { papers } = usePrefs(), { sheet } = d
  const found = d.chapters('found').filter((c) => d.concepts(c.id).length > 0)
  const foundation = found.length > 0 && <Row gut="" name="Foundations" meta="Short refreshers: algebra, logs, limits, binary" fact={`${found.length} chapters`} to="syllabus/found" sel={sel === 'found'} />
  if (!sheet) return <>
    {d.subjects.map((s) => <Row flat name={s.name} to={'syllabus/' + s.id} sel={sel === s.id} />)}
    {foundation && <><Sec title="Not on the paper" />{foundation}</>}
  </>
  // with one paper, the subjects only the other one asks
  const other = papers === 'both' ? [] : d.subjects.filter((s) => d.paperFor(s.id) !== d.paper)
  const begun = sheet.rows.some((r) => r.filled || r.half)
  return (
    <>
      <p class={sheet.covered ? 'k-pad syl-count' : 'k-pad syl-count k-meta'}>{sheet.covered ? <><span class="k-n">{sheet.covered}</span> <b>of 100 marks covered</b></> : '100 marks. One cell is one mark.'}</p>
      {sheet.rows.map((r) => <MarksRow key={r.id} row={r} to={'syllabus/' + r.id} next={r.id === marker} sel={r.id === sel} />)}
      <p class="k-meta syl-note">{PAPERS[d.paper]} A cell fills when you answer that chapter's questions right.</p>
      {(foundation || other.length > 0) && <Sec title="Not on the paper" />}
      <div>{foundation}
        {other.map((s) => <Row gut="" name={s.name} meta={`Only in the ${d.paperFor(s.id)} paper`} to={'syllabus/' + s.id} sel={sel === s.id} />)}</div>
      {begun && <><Sec title="What the cells mean" /><ul class="k-pad syl-legend">{LEGEND.filter(([c]) => c !== 'next' || d.next).map(([c, text]) => <li><Cells cells={[c]} />{text}</li>)}</ul></>}
    </>
  )
}

/** The action of the whole paper: the next chapter, or mixed questions when everything is covered. */
export const PaperMove = ({ d }: { d: Syl }) => d.next ? <ChapterMove d={d} ch={d.next} paper={d.paper} />
  : d.sheet && moduleEnabled('practice') ? <Mixed scope={{}} n={20} line="20 questions across the paper" /> : null
