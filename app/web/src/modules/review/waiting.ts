/** Which cards wait. New ones only come from chapters that were begun, so nobody has to learn a formula of a chapter they have never opened. */
import { getConceptProgress, getDueCards, getTopics } from '../../api'
import type { Card, Topic } from '../../types'

/** Chapters with an answer or a concept read, the latest studied first. */
export function begun(topics: Topic[], read: Map<string, string>): Topic[] {
  const opened = new Set([...read].filter(([, status]) => status === 'got_it').map(([key]) => key.split('/')[0])), last = (t: Topic) => t.progress?.last_studied_on ?? ''
  return topics.filter((t) => t.parent_id && ((t.progress?.questions_done ?? 0) > 0 || opened.has(t.id))).sort((a, b) => last(b).localeCompare(last(a)))
}
export interface Waiting {
  /** Reviewed before and due again, from any chapter. */
  due: Card[]
  /** Looked for only when nothing is due: new ones of `chapter`, as many as today allows. */
  fresh: Card[]; chapter?: Topic
  /** Some chapter was begun. */
  any: boolean
}
/** `done`: rated a moment ago, so the server may not know it yet. */
export async function waitingCards(done: Set<string> = new Set()): Promise<Waiting> {
  const [all, topics, read] = await Promise.all([getDueCards(), getTopics().catch(() => [] as Topic[]), getConceptProgress().catch(() => new Map<string, string>())])
  const due = all.filter((c) => !c.is_new && !done.has(c.id)), chapters = begun(topics, read), any = chapters.length > 0
  // no new one among the cards of all chapters: today's share is used up
  if (!due.length && all.some((c) => c.is_new)) for (const chapter of chapters.slice(0, 12)) {
    const fresh = (await getDueCards(100, chapter.id).catch(() => [])).filter((c) => c.is_new && !done.has(c.id))
    if (fresh.length) return { due, fresh, chapter, any }
  }
  return { due, fresh: [], any }
}
