import type { Q } from '../../types'

/** Easy to hard: recent papers first, then by difficulty, then the author's order. */
export const byEase = (a: Q, b: Q) => Number(a.pre2017) - Number(b.pre2017) || a.difficulty - b.difficulty || (a.order_in_topic ?? 999) - (b.order_in_topic ?? 999) || (b.year ?? 0) - (a.year ?? 0) || Number(a.q_no) - Number(b.q_no)

export const LEVELS = ['Concept check', 'One step', 'Two steps', 'GATE, 2 marks', 'Hardest']

export type SetState = 'locked' | 'avail' | 'current' | 'done'
/** One set of questions. `title` is what the row says; `note` is how hard it is, when known. */
export interface QSet { key: string; kind: 'level' | 'pyq'; level?: number; title: string; note?: string; ids: string[]; done: number; total: number; state: SetState }

const isPaper = (q: Q) => q.source === 'official'
const levelOf = (q: Q) => q.level ?? 3
const papers = (qs: Q[]) => qs.filter(isPaper).sort(byEase)
/** The order of the sets as one list: levels 1 to 5, then past papers from easy to hard. */
export const inPathOrder = (qs: Q[]) => [...qs.filter((q) => !isPaper(q)).sort((a, b) => levelOf(a) - levelOf(b) || byEase(a, b)), ...papers(qs)]

/**
 * Up to three questions on the concept that was just read: the ones not answered right yet first, easy to hard. `first`: nothing in the chapter was
 * answered right so far, so levels 4 and 5 wait.
 */
export const afterReading = (qs: Q[], topic: string, atom: string, right: (id: string) => boolean, first: boolean): string[] =>
  qs.filter((q) => q.topic_id === topic && !isPaper(q) && !q.outside_syllabus && q.atoms?.includes(atom) && (!first || levelOf(q) <= 3))
    .sort((a, b) => Number(right(a.id)) - Number(right(b.id)) || levelOf(a) - levelOf(b) || byEase(a, b)).slice(0, 3).map((q) => q.id)

/** The question sets of a chapter (or of any list): five levels, then past papers easy to hard. Nothing is locked except an empty set. */
export function buildPath(inScope: Q[], solved: (q: Q) => boolean): QSet[] {
  const set = (key: string, qs: Q[], rest: Pick<QSet, 'kind' | 'title' | 'level' | 'note'>): QSet => {
    const done = qs.filter(solved).length
    return { key, ids: qs.map((q) => q.id), done, total: qs.length, state: !qs.length ? 'locked' : done === qs.length ? 'done' : 'avail', ...rest }
  }
  const sets = LEVELS.map((name, i) => set('L' + (i + 1), inScope.filter((q) => !isPaper(q) && levelOf(q) === i + 1).sort(byEase), { kind: 'level', level: i + 1, title: `Level ${i + 1}: ${name}` }))
  const pyqs = papers(inScope), per = Math.max(8, Math.ceil(pyqs.length / 8))
  for (let i = 0; i * per < pyqs.length; i++) {
    const qs = pyqs.slice(i * per, (i + 1) * per), avg = qs.reduce((n, q) => n + q.difficulty, 0) / qs.length
    sets.push(set('P' + (i + 1), qs, { kind: 'pyq', title: `Past papers ${i + 1}`, note: avg < 2.4 ? 'Easier' : avg < 3.4 ? 'Medium' : 'Harder' }))
  }
  const next = sets.find((s) => s.state === 'avail')
  if (next) next.state = 'current'
  return sets
}

/** A short session from a set: unsolved questions first, topped up with solved ones so it is never tiny. */
export function sessionIds(s: QSet, byId: Map<string, Q>, solved: (q: Q) => boolean): string[] {
  const qs = s.ids.map((i) => byId.get(i)!).filter(Boolean)
  const pick = qs.filter((q) => !solved(q)).slice(0, s.kind === 'level' ? 6 : 8)
  for (const q of qs) { if (pick.length >= Math.min(5, qs.length)) break; if (!pick.includes(q)) pick.push(q) }
  return qs.filter((q) => pick.includes(q)).map((q) => q.id)
}
