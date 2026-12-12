/**
 * What continues a chapter. One definition for the Syllabus, the hub, Today, the restart screen and the session summary:
 * read the next concept, else answer 5 questions, else (covered) mix it with other chapters or check it again.
 */
import { getAttempts, getBank, getConceptProgress, getConcepts } from '../../api'
import { frac, isStale, need, stateOf } from '../../marks'
import { startSession } from '../../queue'
import { go } from '../../router'
import type { Concept, Q, Topic } from '../../types'
import { fmtDate, today } from '../../util'
import { moduleEnabled } from '../index'
import { inPathOrder } from '../practice/path'

export interface Step {
  /** Words for the hub's one action. A title can hold $math$ from a concept name. */
  title: string; line: string
  /** Set when the step is a concept: its id, and the reader route, so the action can be a real link. */
  atom?: string; to?: string
  /** Opens it. `replace` swaps the current history entry instead of adding one. */
  run: (replace?: boolean) => Promise<void>
}

/** Right answers so far, capped at what covers the chapter. */
export const rightSoFar = (ch: Topic) => Math.round(frac(ch) * need(ch))
export const dayText = (d: string) => fmtDate(d, { day: 'numeric', month: 'short' })

/** `concepts`: the chapter's own, in order. `read`: "topic/atom" -> status. undefined when there is nothing to offer (modules off). */
export function chapterStep(ch: Topic, concepts: Concept[], read: Map<string, string>, day = today()): Step | undefined {
  const own = moduleEnabled('learn') ? concepts.filter((c) => c.topic_id === ch.id) : []
  const unread = (c: Concept) => read.get(`${c.topic_id}/${c.atom_id}`) !== 'got_it'
  const i = own.findIndex(unread), state = stateOf(ch)
  if (i >= 0 && (state !== 'covered' || !moduleEnabled('practice'))) {
    const to = `learn/${ch.id}/${own[i].atom_id}`, fresh = state === 'new' && own.every(unread)
    return { title: `${fresh ? 'Start' : 'Continue'} ${own[i].name}`, line: `Concept ${i + 1} of ${own.length}, about 5 min`, atom: own[i].atom_id, to, run: async (replace) => go(to, replace) }
  }
  if (!moduleEnabled('practice')) return undefined
  if (state !== 'covered') return { title: 'Practise 5 questions', line: `${rightSoFar(ch)} of ${need(ch)} right so far`, run: (replace) => practise(ch, false, replace) }
  if (isStale(ch, day)) return { title: 'Check again, 5 questions', line: `Last done ${dayText(ch.progress!.last_studied_on!)}`, run: (replace) => practise(ch, true, replace) }
  return { title: 'Mixed practice, 10 questions', line: 'This chapter with others', run: async () => (await import('../test/Test')).begin('quick', { weak: true }, 10) }
}

/** Opens the next step of a chapter, loading what it needs. For screens that do not hold concepts and progress themselves. */
export async function continueChapter(ch: Topic, replace = false): Promise<void> {
  const [concepts, read] = await Promise.all([getConcepts().catch(() => ({ items: [] as Concept[] })), getConceptProgress().catch(() => new Map<string, string>())])
  const step = chapterStep(ch, concepts.items, read)
  return step ? step.run(replace) : go('syllabus/' + ch.id, replace)
}

/** Five questions: the next unsolved ones in the order of the question sets, or (`again`) the right answers given longest ago. */
export function pickFive(qs: Q[], att: Map<string, { correct: boolean; at: string }>, again: boolean): string[] {
  const order = inPathOrder(qs), right = (q: Q) => !!att.get(q.id)?.correct
  const oldest = order.filter(right).sort((a, b) => att.get(a.id)!.at.localeCompare(att.get(b.id)!.at)), open = order.filter((q) => !right(q))
  return (again ? [...oldest, ...open] : [...open, ...oldest]).slice(0, 5).map((q) => q.id)
}

async function practise(ch: Topic, again: boolean, replace?: boolean) {
  const [bank, att] = await Promise.all([getBank(), getAttempts()])
  const ids = pickFive(bank.filter((q) => q.topic_id === ch.id && !q.outside_syllabus), att, again)
  if (!ids.length) return go(`syllabus/${ch.id}/questions`, replace)
  startSession(ids, `${ch.name}: ${again ? 'check again' : 'practice'}`, 'syllabus/' + ch.id)
  go('q/' + ids[0], replace)
}
