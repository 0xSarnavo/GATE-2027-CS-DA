import { useState } from 'preact/hooks'
import { addTask, isQueued } from '../../api'
import { Blank, LoadError, Row, Sec, Skeleton, useMarks } from '../../kit'
import { asked, marks, marksText, SPAN, stateOf, type Paper, type Weightage } from '../../marks'
import { go } from '../../router'
import type { Topic } from '../../types'
import { Header, Icon, toast } from '../../ui'
import { addDays, today } from '../../util'
import { moduleEnabled, useModules } from '../index'
import { stateText } from '../syllabus/data'
import { PaperSwitch } from '../syllabus/Sheet'

/** Every chapter the paper asks, most marks first, cut where half of the 100 marks is reached and again at three quarters. */
export function ranked(topics: Topic[], w: Weightage, paper: Paper) {
  const years = (t: Topic) => w[paper]?.chapters[t.id]?.years ?? 0
  const all = topics.filter((t) => marks(t, paper, w) > 0).sort((a, b) => marks(b, paper, w) - marks(a, paper, w) || years(b) - years(a))
  const upTo = (share: number) => { let sum = 0; const i = all.findIndex((t) => (sum += marks(t, paper, w)) >= share); return i < 0 ? all.length : i + 1 }
  const half = upTo(50), most = Math.max(half, upTo(75))
  return { all, half, parts: [all.slice(0, half), all.slice(half, most), all.slice(most)] }
}

export default function Priority() {
  useModules()
  const m = useMarks(), [added, setAdded] = useState<Set<string>>(new Set()), [all, setAll] = useState(false)
  const plan = moduleEnabled('planner')
  const { topics, weightage: w, paper } = m
  const r = topics && w && w[paper] ? ranked(topics, w, paper) : undefined
  const add = async (t: Topic) => {
    if (added.has(t.id)) return
    const date = addDays(today(), 1)
    setAdded(new Set(added).add(t.id))
    try {
      const x = await addTask({ date, title: `Practise ${t.name}`, type: 'pyq', topic_id: t.id, subject_id: t.parent_id, est_minutes: 30, priority: 1 })
      toast(isQueued(x) ? 'Saved offline, will sync' : `Added to tomorrow: ${t.name}`, { label: 'Open plan', run: () => go('plan/' + date) })
    } catch (e: any) { setAdded((s) => { const n = new Set(s); n.delete(t.id); return n }); toast(e?.message || 'Could not add it. Try again.') }
  }
  const subject = (t: Topic) => topics!.find((x) => x.id === t.parent_id)?.name
  const list = (ts: Topic[]) => <div>{ts.map((t) => (
    <Row key={t.id} n={marksText(marks(t, paper, w!))} name={t.name} to={'syllabus/' + t.id} meta={<>{[subject(t), stateOf(t) !== 'new' && stateText(t)?.toLowerCase()].filter(Boolean).join(', ')}{(w![paper]!.chapters[t.id]?.years ?? 0) < SPAN[paper] && <><br />{asked(t, paper, w!)}</>}</>}
      control={plan ? <button type="button" class="icon-btn" disabled={added.has(t.id) || stateOf(t) === 'covered'} aria-label={stateOf(t) === 'covered' ? `${t.name} is covered` : added.has(t.id) ? `${t.name} is in tomorrow's plan` : `Add ${t.name} to tomorrow's plan`} onClick={() => add(t)}>{added.has(t.id) ? <Icon.check /> : <Icon.plus />}</button> : undefined} />
  ))}</div>
  return <>
    <Header title="Where the marks are" onBack sub={plan && "+ puts a chapter in tomorrow's plan."} />
    <main class="page k-flush pri">
      <PaperSwitch />
      {m.loading || (m.error && !r) ? m.error ? <LoadError error={m.error} retry={m.reload} /> : <Skeleton rows={8} />
        : !r?.all.length ? <Blank>There are no marks to rank for this paper yet.</Blank> : <>
        <div class="k-pad prg-top"><span class="k-display">{r.half}</span><p><b>chapters hold half of the {paper} paper</b><br /><span class="k-meta">of {r.all.length} that have been asked</span></p></div>
        <Sec title="The first half" fact="Average marks" />{list(r.parts[0])}
        <Sec title="The next quarter" fact={`${r.parts[1].length} chapters`} />{list(r.parts[1])}
        <Sec title="The last quarter" fact={`${r.parts[2].length} chapters`} />{all ? list(r.parts[2]) : <div class="k-pad"><button type="button" class="btn" onClick={() => setAll(true)}>Show {r.parts[2].length} chapters</button></div>}
      </>}
    </main>
  </>
}
