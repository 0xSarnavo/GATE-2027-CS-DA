/**
 * The one definition of "covered". Every screen that shows progress reads it from here; no screen computes its own.
 *
 * A paper is 100 marks and is drawn as 100 cells. Right answers fill a chapter, a chapter fills its share of the
 * subject's cells. Reading fills nothing, and time never empties a cell, it only marks it as worth checking again.
 *
 * Pure functions over GET /topics and GET /weightage, so they can be tested without a browser.
 */
import type { WeightPaper } from './api'
import type { Topic } from './types'
import { dayDiff, today } from './util'

export type Paper = 'CS' | 'DA'
export type Weightage = Record<Paper, WeightPaper | null>
export type ChapterState = 'new' | 'started' | 'covered'

/** Years of past papers behind the averages: CS 2017 to 2026, DA 2024 to 2026. */
export const SPAN: Record<Paper, number> = { CS: 10, DA: 3 }
const STALE_DAYS = 21
const EPS = 1e-6

/** The paper in use, for drawing and for ranking alike. The CS / DA switch counts only for someone taking both. */
export const activePaper = (p: { papers: Paper | 'both'; paperView: Paper }): Paper => (p.papers === 'both' ? p.paperView : p.papers)

// ---------- one chapter ----------
/** Right answers that cover a chapter. */
export const need = (ch: Topic) => Math.min(20, Math.max(10, Math.ceil((ch.question_count ?? 0) / 5)))
export const frac = (ch: Topic) => Math.min(1, (ch.progress?.questions_correct ?? 0) / need(ch))
/** Average marks of a chapter in a paper, 0 when it has not been asked there. */
export const marks = (ch: Topic, paper: Paper, w: Weightage) => w[paper]?.chapters[ch.id]?.avg_marks ?? 0
export const stateOf = (ch: Topic): ChapterState => (!ch.progress?.questions_done ? 'new' : frac(ch) === 1 ? 'covered' : 'started')
export const isStale = (ch: Topic, day: string) => stateOf(ch) === 'covered' && !!ch.progress?.last_studied_on && dayDiff(ch.progress.last_studied_on, day) > STALE_DAYS
/** Right answers that fill one cell. undefined when the chapter is worth less than a mark: it fills only part of one. */
export const rightPerCell = (ch: Topic, paper: Paper, w: Weightage) => { const m = marks(ch, paper, w); return m >= 1 ? Math.ceil(need(ch) / m) : undefined }

// ---------- the paper ----------
export interface SubjectRow {
  id: string; name: string
  /** average marks, and the whole cells they get */
  marks: number; cells: number
  /** covered cells (stale ones included), then at most one half cell */
  filled: number; half: 0 | 1; stale: number
}
/** rows: subjects with marks in this paper, biggest first. covered: the "N of 100" shown everywhere. */
export interface PaperSheet { paper: Paper; rows: SubjectRow[]; covered: number }

/** Largest-remainder rounding, so the rows always total 100. Ties keep their order. */
function toCells(avg: number[]): number[] {
  const cells = avg.map((v) => Math.floor(v))
  const order = avg.map((v, i) => [v - cells[i], i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  const left = 100 - cells.reduce((a, b) => a + b, 0)
  for (let k = 0; k < left && order.length; k++) cells[order[k % order.length][1]]++
  return cells
}

/** null until the weightage of this paper is there. `day` is today(), for the "check again" corners. */
export function paperSheet(paper: Paper, topics: Topic[], w: Weightage, day: string): PaperSheet | null {
  const data = w[paper]
  if (!data) return null
  const subjects = Object.entries(data.subjects).filter(([, avg]) => avg > 0)
  const cells = toCells(subjects.map(([, avg]) => avg))
  const rows = subjects.map(([id, avg], i): SubjectRow => {
    const n = cells[i], own = topics.filter((t) => t.parent_id === id && marks(t, paper, w) > 0)
    const gained = own.reduce((a, t) => a + marks(t, paper, w) * frac(t), 0)
    // the last cell waits for every chapter, except in a one cell subject
    const filled = own.length && own.every((t) => stateOf(t) === 'covered') ? n : Math.min(Math.max(1, n - 1), n, Math.floor(gained + EPS))
    const half = filled < n && (gained - filled > EPS || own.some((t) => stateOf(t) === 'started')) ? 1 : 0
    const stale = Math.min(filled, Math.floor(own.reduce((a, t) => a + (isStale(t, day) ? marks(t, paper, w) : 0), 0) + EPS))
    return { id, name: topics.find((t) => t.id === id)?.name ?? id, marks: avg, cells: n, filled, half, stale }
  }).sort((a, b) => b.cells - a.cells || b.marks - a.marks)
  return { paper, rows, covered: rows.reduce((a, r) => a + r.filled, 0) }
}

/**
 * Where Continue goes: the started chapter studied last, else the uncovered chapter with the most marks. Only chapters
 * with marks in this paper, so the marker always has a row to sit on and Foundations are never the target. `subject`
 * limits it to one subject; for a subject of the other paper, pass that paper. undefined: nothing left to cover.
 */
export function nextChapter(paper: Paper, topics: Topic[], w: Weightage, subject?: string): Topic | undefined {
  const years = (t: Topic) => w[paper]?.chapters[t.id]?.years ?? 0
  const last = (t: Topic) => t.progress?.last_studied_on ?? ''
  const open = topics.filter((t) => (!subject || t.parent_id === subject) && marks(t, paper, w) > 0 && stateOf(t) !== 'covered')
    .sort((a, b) => marks(b, paper, w) - marks(a, paper, w) || years(b) - years(a))
  return open.filter((t) => stateOf(t) === 'started').sort((a, b) => last(b).localeCompare(last(a)))[0] ?? open[0]
}

/**
 * What one answer does to the paper, before the server says so. `topics` is the state before the answer, `prev` the
 * latest earlier attempt at the same question. `rise` is how many marks this answer covered: show the gain row when it
 * is above 0, with `row` for "{name}, {filled} of {cells}". Pass the returned `topics` to the next call in a session.
 */
export function afterAnswer(topics: Topic[], w: Weightage, paper: Paper, question: { topic_id: string }, prev: { correct: boolean } | null | undefined, correct: boolean, day = today()):
  { topics: Topic[]; covered: number; rise: number; row?: SubjectRow } {
  const next = topics.map((t) => t.id !== question.topic_id ? t : { ...t, progress: { ...t.progress,
    questions_done: (t.progress?.questions_done ?? 0) + (prev ? 0 : 1),
    questions_correct: Math.max(0, (t.progress?.questions_correct ?? 0) + Number(correct) - Number(!!prev?.correct)), last_studied_on: day } })
  const before = paperSheet(paper, topics, w, day), after = paperSheet(paper, next, w, day)
  const subject = topics.find((t) => t.id === question.topic_id)?.parent_id
  return { topics: next, covered: after?.covered ?? 0, rise: Math.max(0, (after?.covered ?? 0) - (before?.covered ?? 0)), row: after?.rows.find((r) => r.id === subject) }
}

/**
 * Right answers until the next cell of this chapter's subject fills: in this chapter first, then in the ones Continue goes on to. undefined when
 * there is no such cell: a chapter without marks in this paper, or a subject that is covered.
 */
export function toNextCell(ch: Topic, topics: Topic[], paper: Paper, w: Weightage): number | undefined {
  if (!ch.parent_id || marks(ch, paper, w) <= 0) return undefined
  const filled = (ts: Topic[]) => paperSheet(paper, ts, w, today())?.rows.find((r) => r.id === ch.parent_id)?.filled ?? 0
  let own = topics.filter((t) => t.parent_id === ch.parent_id), at: Topic | undefined = own.find((t) => t.id === ch.id) ?? ch
  const before = filled(own)
  for (let n = 1; ; n++) {
    if (stateOf(at) === 'covered') at = nextChapter(paper, own, w, ch.parent_id)
    if (!at) return undefined
    const t: Topic = at = { ...at, progress: { ...at.progress, questions_done: (at.progress?.questions_done ?? 0) + 1, questions_correct: (at.progress?.questions_correct ?? 0) + 1 } }
    own = own.map((x) => (x.id === t.id ? t : x))
    if (filled(own) > before) return n
  }
}

// ---------- words ----------
/** For the left margin: "7", "<1", or "-" when a chapter has not been asked. */
export const marksText = (m: number) => (m <= 0 ? '-' : m < 1 ? '<1' : String(Math.round(m)))
/** "Asked every year", "Asked in 7 of the last 10 years", "Asked in all 3 papers so far", "Not asked in DA papers so far". No full stop. */
export function asked(ch: Topic, paper: Paper, w: Weightage): string {
  const years = w[paper]?.chapters[ch.id]?.years ?? 0
  const span = SPAN[paper], all = years >= span
  if (!years) return `Not asked in ${paper} papers so far`
  // a paper with this few years behind it has no "every year" yet
  if (span < 5) return `Asked in ${all ? 'all' : `${years} of`} ${span} papers so far`
  return all ? 'Asked every year' : `Asked in ${years} of the last ${span} years`
}
/** "About 7 marks a paper, asked every year". */
export function why(ch: Topic, paper: Paper, w: Weightage): string {
  const m = marks(ch, paper, w), n = Math.round(m), a = asked(ch, paper, w)
  return m <= 0 ? a : `${m < 1 ? 'Under 1 mark' : `About ${n} mark${n === 1 ? '' : 's'}`} a paper, a${a.slice(1)}`
}
/** What it takes, for the hub and the restart screen. Empty for Foundations and chapters without marks. */
export function fills(ch: Topic, paper: Paper, w: Weightage): string {
  const k = rightPerCell(ch, paper, w)
  return k ? `${k} right answers fill a cell.` : marks(ch, paper, w) > 0 ? `Part of one mark. ${need(ch)} right answers cover this chapter.` : ''
}
