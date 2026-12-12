import { useEffect, useState } from 'preact/hooks'
import { getConceptProgress, getConcepts, getDueCards, getFullPlan, getPlanStart, getSettings, getStats, getTopics, peek } from '../../api'
import { Move, Skeleton, useMarks } from '../../kit'
import { fills, rightPerCell } from '../../marks'
import { go } from '../../router'
import { syncState } from '../../store'
import { RunMove } from '../../tasks'
import type { Concept, Topic } from '../../types'
import { Header, useLoad } from '../../ui'
import { arr, dayDiff, today } from '../../util'
import { moduleEnabled } from '..'
import { chapterStep } from '../syllabus/continue'
import { PileSheet } from './PileUp'
import { SubjectOf } from './SubjectOf'
import { SEEN, countdown, inPile, isRestart, lastStudy, offer, saved } from './restart'

const read = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v) } catch { /* private mode */ } }

/** Points live on the device and outlast a fresh start on the server. They are cleared once, when the server has no answers at all. */
function resetPoints(topics: Topic[]) {
  const { offline, queued } = syncState()
  if (read('gate.xp.reset') || offline || queued || !topics.length || topics.some((t) => t.progress?.last_studied_on)) return
  write('gate.xp', null); write('gate.xp.total', null); write('gate.xp.reset', '1')
}

/** The last study day when Today should open with the restart screen ('none': never studied), else null. */
async function decide(): Promise<string | null> {
  const day = today(), seen = read(SEEN), heat = (s: any) => arr<any>(s?.heatmap)
  // studied this week, as far as this device knows: no need to wait for the server
  const known = lastStudy(heat(await peek('/stats/overview')), arr<Topic>(await peek('/topics')))
  if (known && dayDiff(known, day) < 7) return null
  const miss = () => undefined
  const [stats, topics] = await Promise.all([getStats().catch(miss), getTopics().catch(miss)])
  if (topics) resetPoints(topics)
  if (!stats && !topics) return null
  const last = lastStudy(heat(stats), topics ?? [])
  // "never studied" needs both answers: half of them could be hiding a study day
  if (!last && ((!stats && moduleEnabled('habits')) || (!topics && moduleEnabled('practice')))) return null
  const planStart = last || seen === 'none' ? undefined : await getPlanStart().catch(miss)
  return isRestart({ day, last, planStart, seen }) ? last ?? 'none' : null
}
/** undefined while deciding, then the last study day, or null for a normal day. Any query on `today` means: a normal day. Decided once per visit. */
export function useRestart(query: boolean): string | null | undefined {
  const [r, set] = useState<string | null | undefined>(query ? null : undefined)
  useEffect(() => {
    if (query) return set(null)
    let live = true
    set(undefined); decide().catch(() => null).then((x) => { if (live) set(x) })
    return () => { live = false }
  }, [query])
  return r
}

/** Today after a gap: the exam date, five minutes of work, where they lead. No counts of what was not done. */
export function Restart({ last, reload }: { last: string; /** Loads the day again: it is on the other side of "See today's plan". */ reload: () => void }) {
  const fresh = last === 'none', m = useMarks()
  const q = useLoad(() => Promise.all([
    getSettings().catch(() => ({} as Record<string, any>)), getConcepts().then((c) => c.items).catch(() => [] as Concept[]),
    getConceptProgress().catch(() => new Map<string, string>()) as Promise<Map<string, string>>, (moduleEnabled('review') ? getDueCards().then((c) => c.filter((x) => !x.is_new).length) : Promise.resolve(0)).catch(() => 0),
  ]), [])
  const [pile, setPile] = useState(false), [open, setOpen] = useState(false)
  const look = () => { getFullPlan().then((p) => setPile(p.days.some((d) => d.tasks.some((t) => inPile(t, today()))))).catch(() => {}) }
  useEffect(look, [])
  const done = () => write(SEEN, last)
  const plan = () => { done(); go('today?plan=1', true) }

  if ((m.loading && !m.error) || !q.data) return <main class="page k-flush wait"><Skeleton kind="text" rows={6} /></main>
  const [settings, concepts, got, cards] = q.data, { topics, weightage, sheet, next, paper } = m
  const days = settings.exam_date ? dayDiff(today(), settings.exam_date) : -1
  const row = sheet?.rows.find((r) => r.id === next?.parent_id), step = next && chapterStep(next, concepts, got), k = next && weightage && rightPerCell(next, paper, weightage)
  return (
    <>
      <main class="page k-flush tdy rst">
        <div class="tdy-l">
          <Header title={fresh ? 'Fresh start' : 'Welcome back'} />
          <div class="k-pad">
            <p class="tdy-p tdy-when">{countdown(days)}</p>
            {next && weightage && step ? <>
              <h2 class="k-title">Five minutes to get going</h2>
              <p class="tdy-p">{offer(next, paper, weightage, !!step.atom)}</p>
              <RunMove title="Start" line="5 min" run={() => { done(); return step.run() }} />
              <p class="k-links"><button type="button" class="k-txt" onClick={plan}>See today's plan</button>{pile && <button type="button" class="k-txt" onClick={() => setOpen(true)}>Clear old tasks</button>}</p>
            </> : <>
              <Move title="See today's plan" onClick={plan} />
              {pile && <p class="k-links"><button type="button" class="k-txt" onClick={() => setOpen(true)}>Clear old tasks</button></p>}
            </>}
          </div>
        </div>
        {next && step && <SubjectOf chapter={next.id} m={m} />}
        {next && step && !row?.filled && <p class="k-pad k-meta tdy-first">{k ? `${k} right answers fill the first cell.` : fills(next, paper, weightage!)}</p>}
        {!fresh && <p class="k-pad k-meta tdy-saved">{saved((topics ?? []).reduce((n, t) => n + (t.progress?.questions_done ?? 0), 0), [...got.values()].filter((s) => s === 'got_it').length, cards)}</p>}
      </main>
      {open && <PileSheet onClose={() => setOpen(false)} after={() => { done(); look(); reload() }} />}
    </>
  )
}
