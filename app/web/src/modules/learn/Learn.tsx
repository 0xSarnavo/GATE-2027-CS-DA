import { useEffect, useRef, useState } from 'preact/hooks'
import { useActiveStudy } from '../../active-time'
import { getAttempts, getBank, getBlueprint, getBookmarks, getCards, getConceptProgress, getConcepts, getExplainer, getMastery, getMistakes, getNote, getNotes, getPrereqs, getReadiness, getTopics, getVideosForConcept, isQueued, patchCache, putNote, setConcept, submitReadiness, type Prereq, type ReadinessResult } from '../../api'
import { AnimPlayer, ConceptBody, type ExplainerFile, type Scene } from '../../anim'
import { Blank, Box, Cells, LoadError, Row, Skeleton } from '../../kit'
import { Layered, Md } from '../../md'
import { setQueue, startSession } from '../../queue'
import { go } from '../../router'
import { setPrefs, usePrefs } from '../../store'
import { useUnsaved } from '../../update-policy'
import type { Concept, Topic } from '../../types'
import { Header, Sheet, toast, useLoad, useMedia } from '../../ui'
import { arr, cx } from '../../util'
import { moduleEnabled, useModules } from '../index'
import { afterReading } from '../practice/path'
import { qLabel, typeName } from '../practice/Practice'
import { Go, Txt } from '../syllabus/data'
import { AskRows, DoubtForm, type About } from './Help'
import { onward } from './onward'
import { ClipRows, VideoCourse } from './VideoCatalog'

/** The concept reader, and the pages around it. Subjects and chapters themselves live in the Syllabus. */
export default function Learn({ parts }: { parts: string[]; query: URLSearchParams }) {
  const [a, b = ''] = parts
  if (a === 'bookmarks') return <Saved />
  if (a === 'notes') return <NotesList />
  if (a === 'sheet') return <RevisionSheet subject={b} />
  if (a === 'course') return <VideoCourse subject={b} />
  if (a === 'readiness') return <ReadinessPage key={b} chapter={b} />
  return <ConceptPage key={a} topic={a} atom={b} />
}

// ---------- the reader ----------
/** The foundation this concept leans on most, by its words; else the chapter's first one. */
function basicsFor(words: string, foundations: Prereq[]) {
  const w = words.toLowerCase()
  const id = /derivat|differentiab|slope|l.h[oô]pital/.test(w) ? 'found.derivatives'
    : /sin|cos|tan|trig/.test(w) ? 'found.trig'
    : /log|exponent|growth|e\^/.test(w) ? 'found.explog'
    : /series|sum|taylor/.test(w) ? 'found.series'
    : /matrix|vector/.test(w) ? 'found.vectors_matrices'
    : /limit|continu/.test(w) ? 'found.limits_intuition'
    : /factor|fraction|equation/.test(w) ? 'found.algebra' : ''
  return foundations.find((p) => p.id === id) ?? foundations[0]
}

type Panel = 'concepts' | 'help' | 'basics' | 'videos' | 'doubt'

/** Full screen, one concept at a time: idea, figure, worked example, check, and one button that goes on to its questions. */
function ConceptPage({ topic, atom }: { topic: string; atom: string }) {
  useActiveStudy(topic)
  useModules()
  const wide = useMedia('(min-width: 1240px)'), { simple } = usePrefs()
  const topics = useLoad(getTopics, []), concepts = useLoad(getConcepts, []), file = useLoad(() => getExplainer(topic) as Promise<ExplainerFile | null>, [topic])
  const read = useLoad(() => getConceptProgress().catch(() => new Map<string, string>()), []) as ReturnType<typeof useLoad<Map<string, string>>>
  const bank = useLoad(() => getBank().catch(() => []), []), tried = useLoad(getAttempts, [])
  const basics = useLoad(() => getPrereqs(topic).catch(() => null), [topic])
  const vids = useLoad(() => getVideosForConcept(topic, atom).then((v) => ({ atom, items: arr<any>(v) })).catch(() => undefined), [topic, atom]).data
  const [panel, setPanel] = useState<Panel | null>(null)
  const [at, setAt] = useState({ atom, step: 0 }), step = at.atom === atom ? at.step : 0, setStep = (n: number) => setAt({ atom, step: n })

  const own = (concepts.data?.items ?? []).filter((c) => c.topic_id === topic), n = own.length
  const i = own.findIndex((c) => c.atom_id === atom), c: Concept | undefined = own[i], prev = own[i - 1], next = i >= 0 ? own[i + 1] : undefined
  const isRead = (c: Concept) => read.data?.get(`${topic}/${c.atom_id}`) === 'got_it', done = !!c && isRead(c)
  const chapter = topics.data?.find((t) => t.id === topic)?.name ?? ''
  const card = file.data?.cards.find((k) => k.atom_id === atom), scenes: Record<string, Scene> = Object.fromEntries((file.data?.scenes ?? []).map((s) => [s.id, s])), scene = card?.scene ? scenes[card.scene] : undefined
  const title = card?.title ?? c?.name ?? ''
  const base = basicsFor(`${title} ${c?.one_line ?? ''}`, basics.data?.foundations ?? []), baseConcepts = (concepts.data?.items ?? []).filter((x) => x.topic_id === base?.id)
  const clips = vids?.atom === atom ? vids.items : [], practice = moduleEnabled('practice')

  const ids = practice ? afterReading(bank.data ?? [], topic, atom, (id) => !!tried.data?.get(id)?.correct, !topics.data?.find((t) => t.id === topic)?.progress?.questions_correct) : []

  const open = (c?: Concept) => { if (c) go(`learn/${topic}/${c.atom_id}`, true) }
  const mark = async (on: boolean) => {
    if (!c || done === on) return
    const key = `${topic}/${atom}`
    read.set((m) => { const x = new Map(m ?? []); if (on) x.set(key, 'got_it'); else x.delete(key); return x })
    try {
      if (isQueued(await setConcept(topic, atom, on ? 'got_it' : null))) toast('Saved offline, will sync')
      // the list this came from may be drawn from the copy on the device
      await patchCache<any>('/concepts/progress', (v) => ({ ...v, items: [...arr<any>(v).filter((x) => x.topic_id !== topic || x.atom_id !== atom), ...(on ? [{ topic_id: topic, atom_id: atom, status: 'got_it' }] : [])] }))
    } catch (e: any) { toast(e?.message || 'Could not save it. Try again.'); read.reload() }
  }
  const after = next ? `learn/${topic}/${next.atom_id}` : `syllabus/${topic}`
  const move = ids.length ? { label: `Try ${ids.length} question${ids.length === 1 ? '' : 's'}`, run: () => { startSession(ids, c?.name ?? title, after); go('q/' + ids[0]) } }
    : next ? { label: 'Next concept', run: () => open(next) } : { label: 'Back to the chapter', run: () => onward(after) }

  const about: About = { kind: 'concept', id: `${topic}/${atom}`, query: `${title} ${chapter}`, text: [title, card?.simple, card?.idea ?? card?.what ?? c?.one_line, card?.definition].filter(Boolean).join('\n\n') }
  const names = <div>{own.map((x, k) => <Row gut={<Box n={k + 1} state={x.atom_id === atom ? 'next' : isRead(x) ? 'on' : undefined} label={isRead(x) ? 'Read' : ''} />} name={<Txt s={x.name} />} sel={x.atom_id === atom} onClick={() => (x.atom_id === atom ? setPanel(null) : open(x))} />)}</div>
  const topRows = <>
    {base && <Row flat name={`Basics: ${base.name}`} onClick={() => setPanel('basics')} />}
    {clips.length > 0 && <Row flat name="Videos" count={clips.length} onClick={() => setPanel('videos')} />}
    {practice && <Row flat name="Practise this concept" to={`syllabus/${topic}/questions?atom=${atom}`} />}
  </>

  // swipe between concepts, except where a swipe belongs to what is under the finger
  const sw = useRef<{ x: number; y: number } | null>(null)
  const start = (e: TouchEvent) => { sw.current = e.touches.length > 1 || (e.target as Element).closest('.anim, .katex, table, pre, textarea') ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const end = (e: TouchEvent) => {
    const s = sw.current; sw.current = null; if (!s) return
    const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y
    if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) open(dx < 0 ? next : prev)
  }
  // a panel that takes the place of another one starts at its top, with the focus in it
  useEffect(() => { if (panel && panel !== 'doubt') { const s = document.querySelector<HTMLElement>('.sheet'); s?.focus(); s?.scrollTo(0, 0) } }, [panel])

  // an explainer that should be there and could not be loaded is an error, not an empty page
  const error = concepts.error || (file.error && (!c || c.has_card) ? file.error : '')
  const ready = !concepts.loading && !file.loading && !!topics.data
  return (
    <div class={cx('rd study', wide && 'rd-wide')}>
      {wide ? <div class="rd-side"><Header mid={<b>{chapter}</b>} /><nav aria-label="Concepts in this chapter">{names}</nav></div>
        : <Header mid={n > 0 && <button class="rd-cells" aria-haspopup="dialog" aria-label={`Concept ${i + 1} of ${n}. Show all concepts`} onClick={() => setPanel('concepts')}><Cells size="sm" cells={own.map((x) => (x.atom_id === atom ? 'next' : isRead(x) ? 'on' : ''))} /></button> || <span />}
          right={<button class="k-txt rd-help" aria-haspopup="dialog" onClick={() => setPanel('help')}>Help</button>} />}
      <div class="rd-col">
        <main class="page rd-main" onTouchStart={start} onTouchEnd={end}>
          {!ready ? (error ? <LoadError error={error} retry={() => { concepts.reload(); file.reload() }} /> : <Skeleton kind="text" rows={6} />)
            : error ? <LoadError error={error} retry={() => { concepts.reload(); file.reload() }} />
            : !c ? <Blank action={<div class="k-links"><Go to={`syllabus/${topic}`}>Open the chapter</Go></div>}>This concept is not here any more.</Blank>
            : <div class="rd-text" key={atom}>
              <p class="k-meta">{chapter}, {`${i + 1}\u00a0of\u00a0${n}`}</p>
              <h1><Txt s={title} /></h1>
              {card ? <ConceptBody uid={'c-' + atom} card={card} scenes={scenes} step={step} onStep={setStep} figure={!wide} onTry={(t) => { if (t.id) { setQueue([t.id]); go('q/' + t.id) } }} />
                : <div class="k-read"><Md text={c.one_line} /></div>}
            </div>}
        </main>
        {ready && c && <div class="actionbar rd-bar"><button class="btn primary" onClick={() => { void mark(true); move.run() }}>{move.label}</button></div>}
      </div>
      {wide && <aside class="rd-margin" aria-label="Figure and help">{ready && c && <div key={atom}>
        {scene && <AnimPlayer scene={scene} step={step} onStep={setStep} />}
        <h2>Help with this</h2>
        {topRows}
        <Row flat name="Copy, search or ask" onClick={() => setPanel('help')} />
      </div>}</aside>}
      {panel && <Sheet title={{ concepts: 'Concepts', help: 'Help with this', basics: base?.name, videos: 'Videos', doubt: 'Ask a doubt' }[panel]} onClose={() => setPanel(null)}>
        {panel === 'concepts' ? names
          : panel === 'doubt' ? <DoubtForm kind="concept" id={about.id} onDone={() => setPanel(null)} />
          : panel === 'videos' ? <ClipRows items={clips} />
          : panel === 'basics' && base ? <div>
            {baseConcepts.map((x) => <Row flat name={<Txt s={x.name} />} to={`learn/${base.id}/${x.atom_id}`} />)}
            {!baseConcepts.length && <p>No concept notes for this one yet.</p>}
            <Row flat name="Open the whole chapter" to={`syllabus/${base.id}`} />
          </div>
          : <div>
            <label class="k-row flat rd-switch"><span class="k-b"><b>Always explain simply</b></span><span class="toggle"><input type="checkbox" role="switch" checked={simple} onChange={() => setPrefs({ simple: !simple })} /><i /></span></label>
            {topRows}
            <AskRows about={about} onDoubt={() => setPanel('doubt')} />
            <Row flat name={done ? 'Mark as not read' : 'Mark as read'} onClick={() => { void mark(!done); setPanel(null); toast(done ? 'Marked as not read' : 'Marked as read') }} />
          </div>}
      </Sheet>}
    </div>
  )
}

// ---------- readiness check ----------
function ReadinessPage({ chapter }: { chapter: string }) {
  const check = useLoad(() => getReadiness(chapter), [chapter])
  const prereqs = useLoad(() => getPrereqs(chapter), [chapter])
  const concepts = useLoad(() => getConcepts().catch(() => ({ items: [] as Concept[] })), [])
  const progress = useLoad(() => getConceptProgress().catch(() => new Map<string, string>()), [])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [result, setResult] = useState<ReadinessResult | null>(null)
  const [busy, setBusy] = useState(false)
  useUnsaved(!result && Object.values(answers).some((x) => x.trim()))
  const name = (id: string) => [...(prereqs.data?.foundations ?? []), ...(prereqs.data?.chapters ?? [])].find((p) => p.id === id)?.name ?? id
  const firstOf = (id: string) => { const c = concepts.data?.items.find((c) => c.topic_id === id && progress.data?.get(`${id}/${c.atom_id}`) !== 'got_it'); return c ? `learn/${id}/${c.atom_id}` : `syllabus/${id}` }
  const submit = async () => {
    setBusy(true)
    try { const r = await submitReadiness(chapter, answers); if (isQueued(r)) toast('Saved offline. Open this again when you are online to see the result.', undefined, 7000); else { setResult(r); scrollTo(0, 0) } }
    catch (e: any) { toast(e?.message || 'Could not check the answers. Try again.') }
    setBusy(false)
  }
  const skip = <button class="k-txt" onClick={() => onward('syllabus/' + chapter)}>Skip</button>, weak = result?.prerequisites.filter((p) => !p.ready) ?? []
  return <>
    <Header title="Readiness check" right={!result && check.data?.available && skip} />
    <main class="page ready study">
      {check.error ? <LoadError error={check.error} retry={check.reload} /> : check.loading ? <Skeleton kind="text" rows={6} />
        : !check.data?.available ? <Blank action={<div class="k-links"><Go to={'syllabus/' + chapter}>Back to the chapter</Go></div>}>There is no readiness check for this chapter yet.</Blank>
        : result ? <>
          <p class="k-title">{result.correct} of {result.total} right</p>
          {weak.length > 0 && <section><h2>Read these first</h2><div>{weak.map((p) => <Row flat name={name(p.id)} to={firstOf(p.id)} />)}</div></section>}
          <section><h2>Your answers</h2><div>{result.questions.map((q) => <Row gut={<Box state={q.correct ? 'on' : undefined} n={q.correct ? undefined : '-'} label={q.correct ? 'Right' : 'Not yet'} />} name={name(q.tests)} meta={<Md text={q.explain} />} />)}</div></section>
        </> : check.data.questions.map((q, i) => <fieldset>
          <legend><span class="k-meta">Question {i + 1} of {check.data!.questions.length}</span><Md text={q.stem} /></legend>
          {q.type === 'MCQ' ? <div class="opts">{q.options?.map((o, k) => {
            const key = typeof o === 'string' ? String.fromCharCode(65 + k) : o.key, on = answers[q.id] === key
            return <label class={cx('opt', on && 'on')}><input type="radio" class="sr" name={q.id} checked={on} onChange={() => setAnswers({ ...answers, [q.id]: key })} /><span class="k">{key}</span><Md text={typeof o === 'string' ? o : o.text} /></label>
          })}</div> : <div class="nat"><label for={'r-' + q.id}>Your answer (a number)</label><input id={'r-' + q.id} type="text" inputMode="decimal" autocomplete="off" value={answers[q.id] ?? ''} onInput={(e) => setAnswers({ ...answers, [q.id]: e.currentTarget.value })} /></div>}
        </fieldset>)}
    </main>
    {check.data?.available && <div class="actionbar">{result
      ? <button class="btn primary grow" onClick={() => (weak[0] ? go(firstOf(weak[0].id)) : onward('syllabus/' + chapter))}>{weak[0] ? `Read ${name(weak[0].id)}` : 'Back to the chapter'}</button>
      : <button class="btn primary grow" disabled={busy || check.data.questions.some((q) => !String(answers[q.id] ?? '').trim())} onClick={submit}>{busy ? 'Checking...' : 'Check answers'}</button>}</div>}
  </>
}

// ---------- notes of a chapter (shown inside its hub) ----------
export function NotesTab({ topic }: { topic: Topic }) {
  const id = topic.id
  const bp = useLoad(() => getBlueprint(id).catch(() => null), [id])
  const ex = useLoad(() => getExplainer(id).catch(() => null), [id])
  const cards = useLoad(() => getCards(id).catch(() => []), [id])
  const { simple: simpleOn } = usePrefs()
  const [peek, setPeek] = useState<boolean | null>(null), [doubt, setDoubt] = useState(false)
  const note = (ex.data as ExplainerFile | null | undefined)?.chapter_note, simple = !!note?.simple && (peek ?? simpleOn)
  const formulas = (cards.data ?? []).filter((c) => (c.tags ?? []).includes('formula'))
  return (
    <div class="nt study">
      {ex.loading ? <Skeleton kind="text" rows={5} /> : note ? <>
        <section><h2>What this chapter is about</h2>
          {simple && <div class="nt-simple"><Md text={note.simple} /></div>}
          <Md text={note.about} />
          {note.simple && <div class="k-links"><button type="button" class="k-txt" aria-expanded={simple} onClick={() => setPeek(!simple)}>{simple ? 'Hide the simpler version' : 'Say it more simply'}</button></div>}
        </section>
        {!!note.gate_patterns?.length && <section><h2>How GATE tests it</h2><ul>{note.gate_patterns.map((p) => <li><Md text={p} /></li>)}</ul></section>}
        {!!note.concept_map?.length && <section><h2>Concepts, in the order to learn them</h2>
          <div class="nt-rows">{note.concept_map.map((c, i) => <Row gut={<Box n={i + 1} />} name={<Txt s={c.title} />} meta={c.one_line && <Txt s={c.one_line} />} to={`learn/${id}/${c.atom_id}`} />)}</div>
        </section>}
      </> : bp.data?.summary_md ? <section><h2>What this chapter is about</h2><Layered focus={bp.data.summary_md} full={bp.data.summary_full_md} /></section> : null}
      {formulas.length > 0 && <section><h2>Formulas</h2>
        <dl>{formulas.map((c) => <div><dt><Md text={c.front} /></dt><dd><Md text={c.back} /></dd></div>)}</dl>
      </section>}
      <NoteEditor key={id} topic={id} />
      <div class="k-links">
        <Go to={`learn/sheet/${topic.subject_id}`}>Revision sheet to print</Go>
        {moduleEnabled('insights') && <button type="button" class="k-txt" onClick={() => setDoubt(true)}>Ask a doubt</button>}
      </div>
      {doubt && <Sheet title="Ask a doubt" onClose={() => setDoubt(false)}><DoubtForm kind="chapter" id={id} onDone={() => setDoubt(false)} /></Sheet>}
    </div>
  )
}

/** A save replaces the whole note, so there is nothing to type in until the note that is there has been read. */
function NoteEditor({ topic }: { topic: string }) {
  const n = useLoad(() => getNote(topic), [topic])
  const [v, setV] = useState<string | null>(null) // what was typed since the last save
  const [busy, setBusy] = useState(false)
  const val = v ?? n.data ?? '', changed = v !== null && v !== n.data
  useUnsaved(changed)
  const save = async () => {
    setBusy(true)
    try { const r = await putNote(topic, val); toast(isQueued(r) ? 'Saved offline, will sync' : 'Note saved'); n.set(val); setV((now) => (now === val ? null : now)) } catch (e: any) { toast(e?.message || 'Could not save it. Try again.') }
    setBusy(false)
  }
  if (n.data === undefined) return <section><h2>My notes</h2>{n.error ? <LoadError error={n.error} retry={n.reload} /> : <Skeleton kind="text" rows={3} />}</section>
  return (
    <section>
      <h2><label for={'note-' + topic}>My notes</label></h2>
      <textarea id={'note-' + topic} rows={4} value={val} placeholder="Tricks, formulas you keep forgetting. $math$ works." onInput={(e) => setV(e.currentTarget.value)} />
      {/[$*`]/.test(val) && <div class="nt-preview"><p class="k-meta">Preview</p><Md text={val} /></div>}
      <button class="btn primary block" disabled={busy || !changed} onClick={save}>{busy ? 'Saving...' : 'Save note'}</button>
    </section>
  )
}

// ---------- saved questions, my notes, revision sheet ----------
function Saved() {
  const bm = useLoad(getBookmarks, [])
  const bank = useLoad(() => getBank().catch(() => []), [])
  const list = (bank.data ?? []).filter((q) => bm.data?.has(q.id))
  return (
    <>
      <Header title="Saved questions" onBack />
      <main class="page k-flush">
        {bm.error ? <LoadError error={bm.error} retry={bm.reload} /> : bm.loading || bank.loading ? <Skeleton /> : !list.length ? <Blank action={<div class="k-links"><Go to="syllabus">Open the Syllabus</Go></div>}>Tap the star on any question to keep it here.</Blank>
          : <div>{list.map((q) => <Row flat name={qLabel(q)} meta={`${typeName(q.type)}, ${q.marks} mark${q.marks === 1 ? '' : 's'}`} onClick={() => { setQueue(list.map((q) => q.id)); go('q/' + q.id) }} />)}</div>}
      </main>
    </>
  )
}

function NotesList() {
  const notes = useLoad(getNotes, [])
  const topics = useLoad(getTopics, [])
  return (
    <>
      <Header title="My notes" onBack />
      <main class="page k-flush">
        {notes.error ? <LoadError error={notes.error} retry={notes.reload} /> : notes.loading ? <Skeleton /> : !notes.data?.length ? <Blank action={<div class="k-links"><Go to="syllabus">Open the Syllabus</Go></div>}>Notes you write in a chapter show up here.</Blank>
          : <div>{notes.data.map((x) => <Row flat name={topics.data?.find((t) => t.id === x.topic_id)?.name ?? ''} meta={<span class="nt-cut"><Md text={x.body} /></span>} to={`syllabus/${x.topic_id}/notes`} />)}</div>}
      </main>
    </>
  )
}

function RevisionSheet({ subject }: { subject: string }) {
  const topics = useLoad(getTopics, []), cards = useLoad(() => getCards().catch(() => []), []), mistakes = useLoad(() => getMistakes(false, 'all').catch(() => []), []), mastery = useLoad(() => getMastery().catch(() => null), [])
  const own = new Set((topics.data ?? []).filter((t) => t.subject_id === subject && t.parent_id).map((t) => t.id))
  const formulas = (cards.data ?? []).filter((c) => c.topic_id && own.has(c.topic_id) && (c.tags ?? []).includes('formula')).slice(0, 8)
  const traps = (mistakes.data ?? []).flatMap((m) => (m.question && own.has(m.question.topic_id) && m.question.trap_note ? [m.question.trap_note] : [])).slice(0, 5)
  const again = (mastery.data?.items ?? []).filter((x: any) => x.subject_id === subject && x.attempts > 0).sort((a: any, b: any) => a.score - b.score).slice(0, 5)
  return <>
    <Header title="Revision sheet" sub={topics.data?.find((t) => t.id === subject)?.name} onBack />
    <main class="page revision-sheet study">
      <div class="no-print"><button class="btn" onClick={() => print()}>Print or save as PDF</button></div>
      <section><h2>Formulas</h2>{formulas.length ? formulas.map((c) => <div class="sheet-row"><b><Md text={c.front} /></b><Md text={c.back} /></div>) : <p>No formula cards for this subject yet.</p>}</section>
      <section><h2>Traps you met</h2>{traps.length ? traps.map((t) => <div class="sheet-row"><Md text={t} /></div>) : <p>The traps of questions you get wrong collect here.</p>}</section>
      <section><h2>Concepts to look at again</h2>{again.length ? again.map((x: any) => <div class="sheet-row">{x.atom_name}</div>) : <p>This fills in once you have answered questions.</p>}</section>
    </main>
  </>
}
