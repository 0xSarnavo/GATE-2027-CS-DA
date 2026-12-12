import { useEffect, useMemo } from 'preact/hooks'
import { getConceptProgress, getConcepts, getMistakes, peek } from '../../api'
import { Tap, useMarks } from '../../kit'
import { isStale, marks, nextChapter, paperSheet, stateOf, type Paper, type PaperSheet, type Weightage } from '../../marks'
import { Md } from '../../md'
import type { Concept, Topic } from '../../types'
import { useLoad } from '../../ui'
import { arr, today } from '../../util'
import { moduleEnabled, useModules } from '../index'
import { useBank } from '../practice/Practice'

/** What the last visit loaded, so coming back from a question draws at once. The fresh numbers replace it when they arrive. */
const seen: { topics?: Topic[]; weightage?: Weightage; concepts?: Concept[]; read?: Map<string, string>; wrong?: string[] } = {}

export interface Syl {
  paper: Paper; topics: Topic[]; weightage: Weightage
  /** null when the marks are not there (questions turned off): plain rows, no cells. */
  sheet: PaperSheet | null; next?: Topic
  /** "Foundations" aside, subjects in the order of the topic list. `chapters` come biggest first. */
  subjects: Topic[]; chapters: (subject: string) => Topic[]
  /** A subject of the other paper is drawn with that paper's marks. */
  paperFor: (subject: string) => Paper
  concepts: (chapter: string) => Concept[]; read: Map<string, string>
  /** Questions of a chapter that the lists show, and how many of them are from past papers. */
  count: (chapter: string) => { all: number; official: number }
  /** Chapters of the open mistakes, one entry per mistake. */
  wrong: string[]
}

export function useSyllabus(): { d?: Syl; error: string; reload: () => void } {
  useModules()
  const m = useMarks(), on = moduleEnabled('practice')
  const c = useLoad(() => getConcepts().then((x) => (seen.concepts = x.items)).catch(() => seen.concepts ?? []), [])
  const r = useLoad(() => getConceptProgress().then((x): Map<string, string> => (seen.read = x)).catch(() => seen.read ?? new Map<string, string>()), [])
  const x = useLoad(() => getMistakes(false).then((ms) => (seen.wrong = ms.flatMap((i) => i.question?.topic_id ?? []))).catch(() => seen.wrong ?? []), [])
  // the topic list belongs to the practice module; with that turned off, the names from the last visit still make a list
  const old = useLoad(async () => (on ? [] : arr<Topic>(await peek('/topics'))), [on])
  const { bank } = useBank()
  if (m.topics) { seen.topics = m.topics; seen.weightage = m.weightage }
  const topics = m.topics ?? seen.topics ?? (old.data?.length ? old.data : undefined)
  const w = m.weightage ?? seen.weightage ?? (topics && m.error ? { CS: null, DA: null } : undefined)
  const concepts = c.data ?? seen.concepts, read = r.data ?? seen.read, wrong = x.data ?? seen.wrong, day = today()

  const d = useMemo((): Syl | undefined => {
    if (!topics || !w || !concepts || !read) return undefined
    const own = new Map<string, Concept[]>(), n = new Map<string, { all: number; official: number }>()
    for (const x of moduleEnabled('learn') ? concepts : []) own.get(x.topic_id)?.push(x) ?? own.set(x.topic_id, [x])
    for (const q of bank ?? []) { const k = n.get(q.topic_id) ?? { all: 0, official: 0 }; k.all++; if (q.source === 'official') k.official++; n.set(q.topic_id, k) }
    const paper = m.paper, has = (p: Paper, s: string) => (w[p]?.subjects[s] ?? 0) > 0
    const paperFor = (s: string): Paper => (has(paper, s) ? paper : has(paper === 'CS' ? 'DA' : 'CS', s) ? (paper === 'CS' ? 'DA' : 'CS') : paper)
    return {
      paper, topics, weightage: w, paperFor, read, wrong: wrong ?? [],
      sheet: on ? paperSheet(paper, topics, w, day) : null, next: nextChapter(paper, topics, w),
      subjects: topics.filter((t) => !t.parent_id && t.id !== 'found' && topics.some((x) => x.parent_id === t.id)),
      chapters: (s) => { const p = paperFor(s), years = (t: Topic) => w[p]?.chapters[t.id]?.years ?? 0; return topics.filter((t) => t.parent_id === s).sort((a, b) => marks(b, p, w) - marks(a, p, w) || years(b) - years(a)) },
      concepts: (id) => own.get(id) ?? [],
      count: (id) => (bank ? n.get(id) ?? { all: 0, official: 0 } : { all: topics.find((t) => t.id === id)?.question_count ?? 0, official: topics.find((t) => t.id === id)?.official_count ?? 0 }),
    }
  }, [topics, w, concepts, read, wrong, bank, m.paper, on, day])
  return { d, error: d ? '' : m.error, reload: m.reload }
}

/** "Next", "Started", "Covered", "Check again" or nothing, for a chapter in a list. */
export const stateText = (ch: Topic, next?: Topic) => {
  const s = stateOf(ch)
  return isStale(ch, today()) ? 'Check again' : s === 'covered' ? 'Covered' : ch.id === next?.id ? 'Next' : s === 'started' ? 'Started' : undefined
}

/** A name that may hold $math$ (some concepts do), set inline. */
export const Txt = ({ s }: { s: string }) => (s.includes('$') ? <span class="syl-in"><Md text={s} /></span> : <>{s}</>)
/** Text link with a route. */
export const Go = ({ to, children }: { to: string; children: string }) => <Tap class="k-txt" to={to}>{children}</Tap>
/** The window title, once the name is known (the shell sets it before the data is there). */
export function useTitle(name?: string) { useEffect(() => { if (name) document.title = `${name} - GATE 27` }, [name]) }
