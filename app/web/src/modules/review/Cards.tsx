import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { useActiveStudy } from '../../active-time'
import { addCard, get, getCards, getDueCards, getTopics, isQueued, reviewCard } from '../../api'
import MatchPairs from '../../games/MatchPairs'
import TimedRecall from '../../games/TimedRecall'
import { sm2Next } from '../../grade'
import { Blank, LoadError, Move, Row, Segs, Skeleton } from '../../kit'
import { Md } from '../../md'
import { useOnScreen } from '../../on-screen'
import { go, back as navBack } from '../../router'
import type { Card } from '../../types'
import { Field, Header, Seg, Sheet, toast, useLoad } from '../../ui'
import { arr, fmtDate, today } from '../../util'
import { moduleEnabled } from '../index'
import { Go } from '../syllabus/data'
import { waitingCards } from './waiting'

export default function Cards({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const [a, b] = parts
  if (a === 'review') return <Review key={query.toString()} query={query} />
  if (a === 'game' && b === 'pairs') return <MatchPairs topic={query.get('topic') || undefined} />
  if (a === 'game' && b === 'recall') return <TimedRecall topic={query.get('topic') || undefined} />
  if (a === 'add') return <><Home /><AddCard topic={query.get('topic') || undefined} /></>
  if (a === 'deck') return <Deck topic={b} />
  return <Home />
}

const s = (n: number) => (n === 1 ? '' : 's')
const minutes = (n: number) => `About ${Math.max(1, Math.ceil(n * .4))} min`
/** New cards are not due: they count only when nothing else waits. */
const waiting = (cards: Card[] = []) => { const due = cards.filter((c) => !c.is_new).length, n = due || cards.length; return { n, fresh: !due, text: (k = n) => `${k} ${due ? '' : 'new '}card${s(k)}`, verb: due ? 'Review' : 'Learn' } }
/** Every card. The server sends 1000 at a time. */
async function allCards(): Promise<Card[]> {
  const out: Card[] = []; let cursor: string | null = null
  do { const r: any = await get(`/cards?limit=1000${cursor ? '&cursor=' + cursor : ''}`); out.push(...arr<Card>(r)); cursor = r?.next ?? null } while (cursor)
  return out
}
const FIRST = 20
const NONE = { due: [], fresh: [], chapter: undefined, any: true }

function Home() {
  const deck = useLoad(() => waitingCards().catch(() => NONE), []).data, cards = useLoad(allCards, []), topics = useLoad(getTopics, [])
  const subjects = useMemo(() => {
    const n = new Map<string, number>(); for (const c of cards.data ?? []) if (c.topic_id) { const id = c.topic_id.split('.')[0]; n.set(id, (n.get(id) ?? 0) + 1) }
    return (topics.data ?? []).filter((t) => !t.parent_id && n.has(t.id)).map((t) => ({ t, n: n.get(t.id)! }))
  }, [cards.data, topics.data])
  const linked = moduleEnabled(['learn', 'practice'])
  const w = waiting(deck?.due.length ? deck.due : deck?.fresh), k = Math.min(w.n, FIRST), from = w.fresh && deck?.chapter, loose = (cards.data ?? []).filter((c) => !c.topic_id).length, error = cards.error || topics.error
  return (
    <>
      <Header title="Cards" onBack crumb="You" />
      <main class="page k-flush">
        {deck && <div class="k-pad">{k > 0 ? <Move title={`${w.verb} ${w.text(k)}`} line={from ? `From ${from.name}, ${minutes(k).toLowerCase()}` : `${w.n > k ? `${w.n} are due. ` : ''}${minutes(k)}`} to={`cards/review?${from ? `topic=${from.id}&` : ''}limit=${k}`} />
          : <p class="k-meta crd-none">{deck.any ? 'Nothing is due.' : 'New cards arrive with each chapter you start.'}</p>}</div>}
        {(!cards.data || !topics.data) ? error ? <LoadError error={error} retry={() => { cards.reload(); topics.reload() }} /> : <Skeleton rows={8} />
          : !cards.data.length ? <Blank action={<Go to="cards/add">Add a card</Go>}>No cards yet.</Blank>
          : <>
            <div class="crd-all">{subjects.map(({ t, n }) => <Row flat name={t.name} count={n} to={linked ? 'syllabus/' + t.id : undefined} />)}
              {loose > 0 && <Row flat name="No chapter" count={loose} to="cards/deck/none" />}</div>
            <div class="k-pad"><div class="k-links"><Go to="cards/add">Add a card</Go></div></div>
          </>}
      </main>
    </>
  )
}

/** cards/deck/none: the cards without a chapter. A chapter's own cards live on its page. */
function Deck({ topic }: { topic: string }) {
  const topics = useLoad(getTopics, [])
  return (
    <>
      <Header title={topic === 'none' ? 'Cards without a chapter' : topics.data?.find((t) => t.id === topic)?.name ?? 'Cards'} onBack crumb="Cards" />
      <main class="page k-flush">
        <div class="k-pad"><div class="k-links crd-top"><Go to={'cards/review?all=1&topic=' + topic}>Go through all</Go><Go to={'cards/add' + (topic === 'none' ? '' : '?topic=' + topic)}>Add a card</Go></div></div>
        <DeckList topic={topic} />
      </main>
    </>
  )
}
/** The cards of one chapter ('none': cards without a chapter), no header, so a chapter page can hold it. Rows are full bleed. */
export function DeckList({ topic }: { topic: string }) {
  const none = topic === 'none'
  const cards = useLoad(() => (none ? allCards().then((c) => c.filter((x) => !x.topic_id)) : getCards(topic)), [topic])
  const [open, setOpen] = useState<string | null>(null)
  if (!cards.data) return cards.error ? <LoadError error={cards.error} retry={cards.reload} /> : <Skeleton rows={4} />
  if (!cards.data.length) return <Blank>No cards here yet.</Blank>
  return (
    <ul class="crd-list">{cards.data.map((c) => { const on = open === c.id; return (
      <li><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : c.id)}>
        <span class="crd-q"><Md text={c.front} /></span>{on && <span class="crd-a"><Md text={c.back} /></span>}
        <span class="k-meta">{!c.reps ? 'New' : !c.due_on || c.due_on <= today() ? 'Due now' : `Due ${fmtDate(c.due_on, { day: 'numeric', month: 'short' })}`}</span>
      </button></li>) })}
    </ul>
  )
}

function AddCard({ topic }: { topic?: string }) {
  const topics = useLoad(() => getTopics().catch(() => []), [])
  const [t, setT] = useState(topic && topic !== 'none' ? topic : ''), [kind, setKind] = useState<'qa' | 'pair'>('qa')
  const [front, setFront] = useState(''), [back, setBack] = useState(''), [hint, setHint] = useState(''), [busy, setBusy] = useState(false)
  const close = () => navBack(() => go('cards')), first = useRef<HTMLTextAreaElement>(null), ready = !!front.trim() && !!back.trim() && !busy
  const save = async (more: boolean) => {
    setBusy(true)
    try {
      const r = await addCard({ topic_id: t || null, kind, front: front.trim(), back: back.trim(), hint: hint.trim() || undefined })
      toast(isQueued(r) ? 'Saved offline, will sync' : 'Card added'); setFront(''); setBack(''); setHint('')
      if (more) first.current?.focus(); else close()
    } catch (e: any) { toast(e?.message || 'Could not save it. Try again.') }
    setBusy(false)
  }
  const all = topics.data ?? [], pair = kind === 'pair'
  return <Sheet title="Add a card" onClose={close}>
    <Field label="Chapter"><select value={t} onChange={(e) => setT(e.currentTarget.value)}><option value="">No chapter</option>
      {all.filter((x) => !x.parent_id).map((r) => { const own = all.filter((x) => x.parent_id === r.id); return own.length ? <optgroup label={r.name}>{own.map((x) => <option value={x.id}>{x.name}</option>)}</optgroup> : null })}</select></Field>
    <Seg value={kind} onChange={setKind} options={[['qa', 'Question, answer'], ['pair', 'Name, formula']]} />
    <Field label={pair ? 'Name' : 'Question'} hint="Put maths between $ signs."><textarea ref={first} rows={2} value={front} onInput={(e) => setFront(e.currentTarget.value)} /></Field>
    <Field label={pair ? 'Formula' : 'Answer'}><textarea rows={2} value={back} onInput={(e) => setBack(e.currentTarget.value)} /></Field>
    <Field label="Hint, if you want one"><input type="text" value={hint} onInput={(e) => setHint(e.currentTarget.value)} /></Field>
    <div class="ex-do"><button class="btn primary block" disabled={!ready} onClick={() => save(false)}>Save card</button><button class="btn block" disabled={!ready} onClick={() => save(true)}>Save and add another</button></div>
  </Sheet>
}

/** 0.5 is "today", 6 "6 days", 45 "2 months". */
const span = (d: number) => { const [n, unit] = d < 1 ? [0, ''] : d < 30 ? [Math.round(d), 'day'] : d < 365 ? [Math.round(d / 30), 'month'] : [Math.round(d / 36.5) / 10, 'year']; return n ? `${n} ${unit}${s(n)}` : 'today' }
const GRADES: [number, string][] = [[0, 'Again'], [3, 'Hard'], [4, 'Good'], [5, 'Easy']]

/** cards/review: 5 cards that wait, see waiting.ts. ?topic= one chapter (all its due cards), ?all=1 every card and not only the due ones, ?limit= at most that many. */
async function reviewSet(q: URLSearchParams): Promise<Card[]> {
  const topic = q.get('topic') || undefined, limit = Math.max(0, Math.floor(Number(q.get('limit')) || 0))
  const none = topic === 'none', id = none ? undefined : topic // the API cannot ask for "no chapter", so filter here
  if (!topic && q.get('all') !== '1') { const w = await waitingCards(); return (w.due.length ? w.due : w.fresh).slice(0, limit || 5) }
  const cards = q.get('all') === '1' ? await (id ? getCards(id) : allCards()) : await getDueCards(none ? 100 : limit || 100, id)
  const set = none ? cards.filter((c) => !c.topic_id) : cards
  return limit ? set.slice(0, limit) : set
}

function Review({ query }: { query: URLSearchParams }) {
  const first = useLoad(() => reviewSet(query), []), topics = useLoad(() => getTopics().catch(() => []), [])
  const [more, setMore] = useState<Card[] | null>(null), set = more ?? first.data
  const [i, setI] = useState(0), [flip, setFlip] = useState(false), watch = useOnScreen(), told = useRef(false), done = useRef(new Set<string>())
  const c = set?.[i], answer = useRef<HTMLDivElement>(null), show = useRef<HTMLButtonElement>(null)
  useActiveStudy(c ? c.topic_id || 'general.unsorted' : null)
  useEffect(watch.restart, [c?.id, more])
  // the keyboard goes on with Enter: show, then the answer, then the next card
  useEffect(() => { (flip ? answer : show).current?.focus({ preventScroll: true }) }, [flip, c?.id])
  if (!set) return <><Header title="Review" mid={<span />} /><main class="page k-flush">{first.error ? <LoadError error={first.error} retry={first.reload} /> : <Skeleton kind="text" rows={2} />}</main></>
  if (!c) return <ReviewEnd n={set.length} query={query} done={done.current} again={(next) => { setMore(next); setI(0) }} />
  const grade = (g: number) => {
    done.current.add(c.id)
    reviewCard(c.id, g, Math.round(watch.read())).then((r) => { if (isQueued(r) && !told.current) { told.current = true; toast('Saved offline, will sync') } }).catch(() => toast('Could not save that card.'))
    setFlip(false); setI(i + 1) // together, or the next answer would show for a moment
  }
  const n = set.length, chapter = topics.data?.find((t) => t.id === c.topic_id)?.name
  return (
    <>
      <Header title="Review" mid={n > 1 && n <= 20 ? <Segs i={i + 1} n={n} label={`Card ${i + 1} of ${n}`} /> : n > 1 ? <span class="k-meta">{i + 1} of {n}</span> : <span />} />
      <main class="page rv">
        <p class="k-meta">{[chapter, (c.is_new ?? !c.reps) && 'new card'].filter(Boolean).join(', ')}</p>
        <div class="rv-q k-title"><Md text={c.front} /></div>
        {!flip && c.hint && <div class="rv-hint k-meta">Hint: <Md text={c.hint} /></div>}
        {flip && <div class="rv-a k-read" ref={answer} tabIndex={-1} aria-label="Answer" role="group"><Md text={c.back} /></div>}
      </main>
      <div class="actionbar">
        {!flip ? <button ref={show} class="btn primary grow" onClick={() => setFlip(true)}>Show answer</button>
          : <div class="rv-do" role="group" aria-label="How well did you know it?">{GRADES.map(([g, l]) => { const d = (c as any).next_intervals?.[g] ?? sm2Next(c.ease, c.interval_d, c.reps, g).interval; return (
            <button class="btn" aria-label={`${l}, back ${d < 1 ? 'today' : `in ${span(d)}`}`} onClick={() => grade(g)}>{l}<span class="k-meta">{span(d)}</span></button>) })}</div>}
      </div>
    </>
  )
}

function ReviewEnd({ n, query, done, again }: { n: number; query: URLSearchParams; done: Set<string>; again: (next: Card[]) => void }) {
  const topic = query.get('topic') ?? '', all = query.get('all') === '1', [busy, setBusy] = useState(false)
  // the answers may still be on their way, so what was just done is taken out here
  const rest = useLoad(() => (all || topic === 'none' ? Promise.resolve([]) : (topic ? getDueCards(100, topic).then((c) => c.filter((x) => !done.has(x.id))) : waitingCards(done).then((w) => (w.due.length ? w.due : w.fresh))).catch(() => [])), [done.size]).data
  const w = waiting(rest), k = Math.min(10, w.n), exit = () => navBack(() => go('cards'))
  return (
    <>
      <Header mid={n > 1 && n <= 20 ? <Segs i={n + 1} n={n} label="All cards done" /> : <span />} />
      <main class="page k-flush"><div class="k-pad rv-end">
        <h1 class="k-title">{n ? `${done.size} card${s(done.size)} done` : 'Nothing is due'}</h1>
        {w.n > 0 ? <p class="k-meta">{w.fresh ? `${w.n} new card${s(w.n)} for today.` : `${w.n} more ${w.n === 1 ? 'is' : 'are'} due.`}</p> : !n && <p class="k-meta">Cards come back here on the day they are due.</p>}
        <div class="ex-do">
          <button class="btn primary block" onClick={exit}>Done</button>
          {k > 0 && <button class="btn block" disabled={busy} onClick={() => { setBusy(true); again(rest!.filter((c) => w.fresh || !c.is_new).slice(0, k)) }}>{w.verb} {w.fresh ? `${k} new card${s(k)}` : `${k} more`}</button>}
        </div>
      </div></main>
    </>
  )
}
