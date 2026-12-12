import { Box, Cells, Row, Sec } from '../../kit'
import { asked, marks, marksText, nextChapter, paperSheet } from '../../marks'
import type { Topic } from '../../types'
import { today } from '../../util'
import { moduleEnabled } from '../index'
import { Go, stateText, type Syl } from './data'
import { ChapterMove, Mixed } from './Sheet'

const things = (n: number, one: string) => `${n}\u00a0${one}${n === 1 ? '' : 's'}`

/** One subject: its marks, the next chapter, every chapter by marks. Body only. `whole`: the paper is complete, so the action covers it all. */
export function Subject({ d, subject, whole }: { d: Syl; subject: Topic; whole?: boolean }) {
  const p = d.paperFor(subject.id), w = d.weightage, chapters = d.chapters(subject.id)
  const sheet = p === d.paper || !d.sheet ? d.sheet : paperSheet(p, d.topics, w, today()), row = sheet?.rows.find((r) => r.id === subject.id)
  const next = nextChapter(p, d.topics, w, subject.id), practice = moduleEnabled('practice'), learn = moduleEnabled('learn')
  const scored = practice && !!row
  const total = chapters.reduce((a, c) => { const n = d.count(c.id); return { all: a.all + n.all, official: a.official + n.official } }, { all: 0, official: 0 })
  const given = (c: Topic) => marks(c, p, w) > 0, asks = scored ? chapters.filter(given) : chapters, rest = scored ? chapters.filter((c) => !given(c)) : []
  const line = (c: Topic) => {
    const on = given(c)
    const n = d.concepts(c.id).length, q = d.count(c.id).all
    const has = [n > 0 && things(n, 'concept'), practice && q > 0 && things(q, 'question')].filter(Boolean).join(', ')
    return <Row flat={!scored} n={scored && on ? marksText(marks(c, p, w)) : undefined} gut={scored && !on ? '' : undefined} name={c.name} fact={practice ? stateText(c, next) : undefined} to={'syllabus/' + c.id}
      meta={scored && on ? <>{asked(c, p, w)}. {has && has + '.'}</> : has} />
  }
  return (
    <>
      {scored && row && <div class="k-pad">
        <div class="syl-facts"><span class="k-display">{row.cells}</span><b>{subject.id === 'ga' ? 'marks in every paper' : `${row.cells === 1 ? 'mark' : 'marks'} a ${p === d.paper ? '' : p + ' '}paper, on average`}</b></div>
        <Cells size="lg" n={row.cells} on={row.filled} half={row.half} stale={row.stale} label={`${row.filled} of ${row.cells} marks covered`} />
      </div>}
      {next ? <ChapterMove d={d} ch={next} paper={p} /> : !scored ? null
        : whole ? <Mixed scope={{}} n={20} line="20 questions across the paper" /> : <Mixed scope={{ subject: subject.id }} n={10} title="Mixed practice, 10 questions" line={`Across ${subject.name}`} />}
      {asks.length > 0 && <><Sec title={scored ? 'Chapters, by marks' : 'Chapters'} /><div>{asks.map(line)}</div></>}
      {rest.length > 0 && <><Sec title={`Not asked in ${p} papers so far`} /><div>{rest.map(line)}</div></>}
      {practice && total.all > 0 && <div class="syl-after"><Row flat name="All questions" fact={total.official ? `${total.official} from past papers` : undefined} count={total.all} to={`syllabus/${subject.id}/questions`} /></div>}
      <div class="k-pad"><div class="k-links">{learn && <Go to={`learn/course/${subject.id}`}>Video course</Go>}{learn && <Go to={`learn/sheet/${subject.id}`}>Revision sheet</Go>}</div>
        {scored && <p class="k-meta syl-end">The number on the left is the chapter's average marks in a {p} paper.</p>}</div>
    </>
  )
}

/** Short refreshers, in the order they build on each other. */
export const Foundations = ({ d }: { d: Syl }) => (
  <div>{d.topics.filter((t) => t.parent_id === 'found' && d.concepts(t.id).length > 0).map((c, i) => <Row gut={<Box n={i + 1} />} name={c.name} fact={moduleEnabled('practice') ? stateText(c) : undefined} to={'syllabus/' + c.id} />)}</div>
)
