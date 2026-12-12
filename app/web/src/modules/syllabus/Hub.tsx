import type { ComponentChildren } from 'preact'
import { lazy, Suspense } from 'preact/compat'
import { useState } from 'preact/hooks'
import { addDoubt, getCards, getDueCards, getPrereqs, getReadiness, isQueued } from '../../api'
import { Blank, Box, Cells, Move, Row, Sec, Skeleton } from '../../kit'
import { asked, fills, frac, isStale, marks, marksText, need, stateOf } from '../../marks'
import type { Topic } from '../../types'
import { Field, Sheet, toast, useLoad } from '../../ui'
import { today } from '../../util'
import { moduleEnabled } from '../index'
import { chapterStep, dayText, rightSoFar } from './continue'
import { Go, Txt, type Syl } from './data'
import { StepMove } from './Sheet'

/** One fact line: how often it is asked, then where you stand. */
function standing(d: Syl, ch: Topic): string {
  const p = d.paperFor(ch.parent_id ?? ''), state = stateOf(ch), last = ch.progress?.last_studied_on
  const first = ch.scope === 'foundation' ? 'Not on the paper' : asked(ch, p, d.weightage)
  const fill = fills(ch, p, d.weightage)
  const now = state === 'new' ? (/^\d/.test(fill) ? `Not started yet: about ${fill}` : fill || `${need(ch)} right answers cover this chapter.`)
    : state === 'started' ? `${rightSoFar(ch)} of ${need(ch)} right answers so far.`
    : `Covered${last ? `, last practised ${dayText(last)}` : ''}.${isStale(ch, today()) ? ' Worth checking again.' : ''}`
  return `${first}. ${now}`
}

/** Everything about one chapter. Body only. */
export function Hub({ d, ch }: { d: Syl; ch: Topic }) {
  const id = ch.id, at = 'syllabus/' + id
  const practice = moduleEnabled('practice'), learn = moduleEnabled('learn'), review = moduleEnabled('review')
  const cards = useLoad(() => (review ? getCards(id).catch(() => []) : Promise.resolve([])), [id])
  const due = useLoad(() => (review ? getDueCards(100, id).catch(() => []) : Promise.resolve([])), [id]).data?.filter((c) => !c.is_new).length
  const pre = useLoad(() => getPrereqs(id).catch(() => null), [id])
  const ready = useLoad(() => (learn ? getReadiness(id).catch(() => null) : Promise.resolve(null)), [id])
  const p = d.paperFor(ch.parent_id ?? ''), m = marks(ch, p, d.weightage), n = Math.max(1, Math.round(m)), on = Math.floor(frac(ch) * n + 1e-6)
  const concepts = d.concepts(id), step = chapterStep(ch, concepts, d.read), isRead = (atom: string) => d.read.get(`${id}/${atom}`) === 'got_it'
  const q = d.count(id), wrong = d.wrong.filter((t) => t === id).length
  const basics = [...(pre.data?.foundations ?? []), ...(pre.data?.chapters ?? [])]
  const checked = (b: string) => ready.data?.latest?.prerequisites.find((x) => x.id === b)?.ready
  return (
    <>
      {practice && <div class="k-pad">
        {m > 0 && <div class="syl-facts"><span class="k-display">{marksText(m)}</span>
          <b>{marksText(m) === '1' ? 'mark' : 'marks'} a paper, on average</b></div>}
        {m > 0 && <Cells size="lg" n={n} on={on} half={on < n && stateOf(ch) === 'started' ? 1 : 0} stale={isStale(ch, today()) ? on : 0} label={`${on} of ${n} covered`} />}
        <p class="k-meta">{standing(d, ch)}</p>
      </div>}
      {step && <StepMove step={step} />}
      <div class="syl-list">
        {practice && <Row flat name="Questions" fact={q.official ? `${q.official} from past papers` : undefined} count={q.all} to={at + '/questions'} />}
        {review && cards.data?.length !== 0 && <Row flat name="Cards" fact={due ? `${due} due` : undefined} count={cards.data?.length} to={at + '/cards'} />}
        {learn && !!ch.video_count && <Row flat name="Videos" count={ch.video_count} to={at + '/videos'} />}
        {learn && <Row flat name="Notes and formulas" to={at + '/notes'} />}
        {practice && wrong > 0 && <Row flat name="Mistakes" count={wrong} to={at + '/mistakes'} />}
      </div>
      {learn && <section>
        <Sec title="Concepts" fact={concepts.length ? `${concepts.filter((c) => isRead(c.atom_id)).length} of ${concepts.length} read` : undefined} />
        {concepts.length === 0 ? <p class="k-pad">No concept notes for this chapter yet. Go straight to the questions.</p>
          : <div>{concepts.map((c, i) => <Row gut={<Box n={i + 1} state={isRead(c.atom_id) ? 'on' : c.atom_id === step?.atom ? 'next' : undefined} label={isRead(c.atom_id) ? 'Read' : undefined} />}
            name={<Txt s={c.name} />} meta={<Txt s={c.one_line} />} to={`learn/${id}/${c.atom_id}`} />)}</div>}
      </section>}
      {basics.length > 0 && <section>
        <Sec title="Basics this chapter uses" />
        <div>{basics.map((b) => <Row flat name={b.name} fact={checked(b.id) ?? b.ready ? 'Read' : undefined} to={'syllabus/' + b.id} />)}
          {ready.data?.available && <Row flat name="Readiness check" fact="2 min" to={'learn/readiness/' + id} />}</div>
      </section>}
      {moduleEnabled('insights') && <AskDoubt chapter={id} />}
    </>
  )
}

function AskDoubt({ chapter }: { chapter: string }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try { const r = await addDoubt('chapter', chapter, note.trim()); toast(isQueued(r) ? 'Saved offline, will sync' : 'Doubt saved'); setOpen(false); setNote('') } catch (e: any) { toast(e?.message || 'Could not save it. Try again.') }
    setBusy(false)
  }
  return (
    <div class="k-pad"><div class="k-links"><button class="k-txt" onClick={() => setOpen(true)}>Ask a doubt</button></div>
      {open && <Sheet title="Ask a doubt" onClose={() => setOpen(false)}>
        <Field label="What is unclear?"><textarea rows={5} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} /></Field>
        <button class="btn primary block" disabled={!note.trim() || busy} onClick={save}>Save doubt</button>
      </Sheet>}
    </div>
  )
}

// ---------- the pages behind the rows ----------
// Their bodies live with the reader and the card decks. Loaded when opened, so the sheet stays light.
const NotesTab = lazy(() => import('../learn/Learn').then((m) => ({ default: m.NotesTab })))
const VideoCatalog = lazy(() => import('../learn/VideoCatalog').then((m) => ({ default: m.VideoCatalog })))
const DeckList = lazy(() => import('../review/Cards').then((m) => ({ default: m.DeckList })))
const Body = ({ kind, children }: { kind: string; children: ComponentChildren }) => <div class={'syl-old syl-' + kind}><Suspense fallback={<Skeleton rows={4} />}>{children}</Suspense></div>

export function CardsPage({ ch }: { ch: Topic }) {
  const cards = useLoad(() => getCards(ch.id), [ch.id]), due = useLoad(() => getDueCards(100, ch.id).catch(() => []), [ch.id])
  const n = cards.data?.length ?? 0, old = (due.data ?? []).filter((c) => !c.is_new).length, fresh = old ? 0 : due.data?.length ?? 0, k = old || fresh, review = `cards/review?topic=${ch.id}`
  if (cards.data && !n) return <Blank action={<Go to={'cards/add?topic=' + ch.id}>Add a card</Go>}>No cards for this chapter yet.</Blank>
  return (
    <>
      {k > 0 && <div class="k-pad syl-move"><Move title={`${old ? 'Review' : 'Learn'} ${k} ${fresh ? 'new ' : ''}card${k === 1 ? '' : 's'}`} line={`About ${Math.max(1, Math.ceil(k * 0.4))} min`} to={`${review}&limit=${k}`} /></div>}
      <div class="k-pad syl-tools">{due.data && !k && n > 0 ? <Go to={review + '&all=1'}>{`Go through all ${n}`}</Go> : <span class="k-meta">{n ? `${n} in all. Tap one to see its answer.` : ''}</span>}<Go to={'cards/add?topic=' + ch.id}>Add a card</Go></div>
      <Body kind="deck"><DeckList topic={ch.id} /></Body>
    </>
  )
}
export const VideosPage = ({ ch }: { ch: Topic }) => <Body kind="videos"><VideoCatalog topic={ch.id} /></Body>
export const NotesPage = ({ ch }: { ch: Topic }) => <Body kind="notes"><NotesTab topic={ch} /></Body>
