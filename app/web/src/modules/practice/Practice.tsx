import { useMemo, useState } from 'preact/hooks'
import { getAttempts, getBank, getBlueprint, getBookmarks, getMistakes, type AttemptRec } from '../../api'
import { Blank, Box, LoadError, Move, Row, Sec, Skeleton } from '../../kit'
import { Md } from '../../md'
import { setQueue, startSession } from '../../queue'
import { go } from '../../router'
import { setPrefs, usePrefs } from '../../store'
import { Field, Header, Seg, Sheet, useLoad } from '../../ui'
import { shuffle } from '../../util'
import { buildPath, byEase, sessionIds, type QSet } from './path'
import type { Q, Topic } from '../../types'

// ---------- the bank and what was answered ----------
interface Agg { total: number; done: number; correct: number }
/** The last bank and attempts this session, so a screen you come back to is drawn at once and keeps its scroll position. */
const seen: { bank?: Q[]; att?: Map<string, AttemptRec> } = {}

export function useBank() {
  const bank = useLoad(() => getBank().then((b) => (seen.bank = b)).catch((e) => { if (seen.bank) return seen.bank; throw e }), [])
  const att = useLoad(() => getAttempts().then((a) => (seen.att = a)), [])
  const { showOutside, showPre2017 } = usePrefs()
  const all = bank.data ?? seen.bank, tried = att.data ?? seen.att
  const visible = useMemo(() => all?.filter((q) => (showOutside || !q.outside_syllabus) && (showPre2017 || !q.pre2017)), [all, showOutside, showPre2017])
  return { bank: visible, all, att: tried, loading: !all || !tried, error: bank.error || att.error, reload: () => { bank.reload(); att.reload() } }
}

export function aggregate(topics: Topic[], bank: Q[] | undefined, att: Map<string, any> | undefined) {
  const kids = new Map<string | null, Topic[]>()
  topics.forEach((t) => { const k = t.parent_id; if (!kids.has(k)) kids.set(k, []); kids.get(k)!.push(t) })
  const direct = new Map<string, Agg>()
  for (const q of bank ?? []) {
    const a = direct.get(q.topic_id) ?? { total: 0, done: 0, correct: 0 }
    a.total++; const at = att?.get(q.id); if (at) { a.done++; if (at.correct) a.correct++ }
    direct.set(q.topic_id, a)
  }
  const agg = new Map<string, Agg>()
  const walk = (t: Topic): Agg => {
    const d = direct.get(t.id) ?? { total: 0, done: 0, correct: 0 }
    const a = { ...d }
    // fall back to server progress when we have no local bank
    if (!bank?.length && t.progress) { a.done = t.progress.questions_done ?? 0; a.correct = t.progress.questions_correct ?? 0; a.total = t.question_count ?? a.done }
    for (const c of kids.get(t.id) ?? []) { const x = walk(c); a.total += x.total; a.done += x.done; a.correct += x.correct }
    agg.set(t.id, a); return a
  }
  ;(kids.get(null) ?? []).forEach(walk)
  return { kids, agg }
}
export const subtreeIds = (kids: Map<string | null, Topic[]>, id: string) => { const s = new Set<string>(); const w = (x: string) => { s.add(x); (kids.get(x) ?? []).forEach((c) => w(c.id)) }; w(id); return s }

// ---------- words for a question ----------
const SUP: Record<string, string> = { 1: '¹', 2: '²', 3: '³' } // the only raised digits in the font
const SYM: Record<string, string> = { cap: '∩', cup: '∪', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', to: '→', rightarrow: '→', gets: '←', leftarrow: '←', Rightarrow: '⇒', implies: '⇒', infty: '∞', times: '×', cdot: '·', ldots: '...', dots: '...', cdots: '...', mid: '|', in: '∈', sum: 'Σ', int: '∫', sqrt: '√', sim: '~', neg: '¬', wedge: '∧', vee: '∨', oplus: '⊕', forall: '∀', exists: '∃', bowtie: '⋈', subseteq: '⊆', equiv: '≡', circ: '∘', partial: '∂', langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', bmod: 'mod',
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', Delta: 'Δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ', Theta: 'Θ', lambda: 'λ', mu: 'μ', xi: 'ξ', pi: 'π', Pi: 'Π', rho: 'ρ', sigma: 'σ', Sigma: 'Σ', tau: 'τ', phi: 'φ', varphi: 'φ', Phi: 'Φ', omega: 'ω', Omega: 'Ω',
  left: '', right: '', quad: ' ', qquad: ' ', displaystyle: '', limits: '', big: '', small: '', large: '', hline: '', mathbb: '', bar: '', hat: '', overline: '', underline: '', textbf: '', textit: '', textsf: '', texttt: '', mathbf: '', mathcal: '', mathrm: '', text: '', operatorname: '', top: 'T' }
const ARG = '\\{((?:[^{}]|\\{[^{}]*\\})*)\\}', FRAC = new RegExp('\\\\[dt]?frac' + ARG + ARG, 'g')
const plainTeX = (s: string) => s.replace(/\$/g, '').replace(/\\begin\{[^}]*\}[\s\S]*?\\end\{[^}]*\}/g, '[matrix]')
  .replace(/\\[dt]?frac\s*(\d)(\d)/g, '$1/$2').replace(/\\[dt]?frac\{(\w+)\}\{(\w+)\}/g, '$1/$2').replace(FRAC, '($1)/($2)')
  .replace(/\\n\b/g, ' ').replace(/\\([a-zA-Z]+)/g, (_, w: string) => SYM[w] ?? w).replace(/\\[,;!: ]/g, ' ').replace(/\\/g, '').replace(/\^\{?([123])\}?(?!\w)/g, (_, d: string) => SUP[d]).replace(/[{}]/g, '').replace(/\*\*|`|^\s*- /gm, '').replace(/\s+/g, ' ').trim()
const paperOf = (q: Q) => (q.session || q.paper || '').replace('-', ' ')
export const qLabel = (q: Q) => (q.source === 'official' ? `${q.year ?? ''} ${paperOf(q)} Q${q.q_no ?? ''}`.trim() : ((q.level ? `Level ${q.level}: ` : '') + plainTeX(q.stem).slice(0, 52) + (plainTeX(q.stem).length > 52 ? '...' : '')))
export const typeName = (t: string) => (t === 'MCQ' ? 'Multiple choice' : t === 'MSQ' ? 'Select all that apply' : t === 'NAT' ? 'Numerical answer' : t)
export const qTitle = (q: Q) => (q.source === 'official' ? qLabel(q) : q.level ? `Ladder level ${q.level}` : 'Practice question')
/** The first words of a question, for a list. Stops before code, tables and pictures. */
const excerpt = (q: Q) => {
  const t = plainTeX(q.stem.split(/```|^\s*\||!\[|\$\$/m)[0] || q.stem.replace(/```\w*/g, '')).slice(0, 112)
  return t.length < 112 ? t : t.slice(0, t.lastIndexOf(' ')) + '...'
}
const marksWord = (n: number) => `${n} mark${n === 1 ? '' : 's'}`
const hard = (q: Q) => (q.difficulty <= 2 ? 'Easy' : q.difficulty === 3 ? 'Medium' : 'Hard')

// ---------- lists ----------
const PAGE = 40
/** Open question `q` with the 14 after it lined up. `go` adds where we came from, so closing returns to this list. */
const lineUp = (q: Q, order: Q[]) => { const i = Math.max(0, order.indexOf(q)); setQueue(order.slice(i, i + 15).map((x) => x.id)) }

function QList({ list, att, next, keep }: { list: Q[]; att?: Map<string, AttemptRec>; next?: Q; keep: Filters }) {
  const [shown, setShown] = useState(keep.shown)
  return (
    <div class="syl-qlist">
      {list.slice(0, shown).map((q, i) => {
        const a = att?.get(q.id)
        const note = !q.has_key ? 'No answer key yet.' : q.answer_check === 'disagrees' ? 'The answer key is in doubt.' : q.needs_review ? 'The text needs a check.' : ''
        return <Row to={'q/' + q.id} onClick={() => lineUp(q, list)} name={q.source === 'official' ? qLabel(q) : q.level ? `Level ${q.level}` : 'Practice question'}
          gut={a?.correct ? <Box state="on" label="Answered right" /> : a ? <Box n="×" label="Answered wrong" /> : q === next ? <Box n={i + 1} state="next" label="Next, not tried" /> : <Box n={i + 1} label="Not tried" />}
          meta={<>{hard(q)}, {marksWord(q.marks)}.{note && ' ' + note}{q.outside_syllabus && ' Outside the 2027 syllabus.'} {excerpt(q)}</>} />
      })}
      {list.length > shown && <div class="k-pad syl-more"><button class="btn" onClick={() => { keep.shown = shown + PAGE; setShown(keep.shown) }}>Show {Math.min(PAGE, list.length - shown)} more</button></div>}
    </div>
  )
}

type Progress = 'all' | 'new' | 'wrong' | 'starred'
interface Filters { src: string; typ: string; year: string; diff: string; st: Progress; shuf: boolean; shown: number }
/** Filters live as long as the app is open, per address, so closing a question returns to the same list. */
const kept = new Map<string, Filters>()
const fresh = (src = 'all'): Filters => ({ src, typ: 'all', year: 'all', diff: 'all', st: 'all', shuf: false, shown: PAGE })

/**
 * The questions of a chapter or a whole subject: sets, all of them with filters, and the ones answered wrong. Body only,
 * rows are full bleed. Query: mode=free (all), mode=examples, source=pyq (all, past papers only), atom= one concept.
 */
export function Questions({ topic, topics, query, mistakes }: { topic: Topic; topics: Topic[]; query: URLSearchParams; mistakes?: boolean }) {
  const id = topic.id, base = 'syllabus/' + id
  const mode = query.get('mode'), source = query.get('source'), atom = query.get('atom') || ''
  const tab = mistakes ? 'mistakes' : mode === 'examples' ? 'examples' : mode === 'free' || source ? 'all' : 'sets'
  const { bank, all, att, loading, error, reload } = useBank()
  const { showOutside } = usePrefs()
  const wrong = useLoad(() => getMistakes(false).catch(() => []), [])
  const starred = useLoad(getBookmarks, [])
  const concepts = useLoad(() => getBlueprint(id).then((b) => b?.atoms ?? []).catch(() => []), [id])
  const [open, setOpen] = useState(false)

  const key = `${id}?${query}`
  if (!kept.has(key)) kept.set(key, fresh(source === 'pyq' ? 'pyq' : 'all'))
  const keep = kept.get(key)!
  const [, redraw] = useState(0)
  const set = (p: Partial<Filters>) => { Object.assign(keep, p, { shown: PAGE }); redraw((n) => n + 1) }
  const { src, typ, year, diff, st, shuf } = keep

  const ids = useMemo(() => subtreeIds(aggregate(topics, undefined, undefined).kids, id), [topics, id])
  const mine = useMemo(() => (bank ?? []).filter((q) => ids.has(q.topic_id) && (!atom || q.atoms?.includes(atom))), [bank, ids, atom])
  const solved = (q: Q) => !!att?.get(q.id)?.correct
  const sets = useMemo(() => buildPath(mine, solved), [mine, att])
  const list = useMemo(() => {
    if (tab === 'mistakes') { const m = new Set((wrong.data ?? []).map((x) => x.question_id)); return mine.filter((q) => m.has(q.id)).sort((a, b) => Number(solved(a)) - Number(solved(b)) || byEase(a, b)) } // still wrong first
    const [lo, hi] = diff === 'all' ? [1, 5] : diff.split('-').map(Number)
    const l = mine.filter((q) => (src === 'all' || (src === 'ladder' ? q.source !== 'official' : src === 'pyq' ? q.source === 'official' && !q.pre2017 : q.pre2017))
      && (typ === 'all' || q.type === typ) && (year === 'all' || String(q.year) === year) && q.difficulty >= lo && q.difficulty <= hi
      && (st === 'all' || (st === 'new' ? !att?.has(q.id) : st === 'starred' ? !!starred.data?.has(q.id) : !!att?.get(q.id) && !solved(q))))
    return shuf ? shuffle(l) : l.sort(byEase)
  }, [tab, mine, att, wrong.data, starred.data, src, typ, year, diff, st, shuf])
  const years = useMemo(() => [...new Set(mine.filter((q) => q.year).map((q) => q.year!))].sort((a, b) => b - a), [mine])
  const outside = useMemo(() => (all ?? []).filter((q) => ids.has(q.topic_id) && q.outside_syllabus).length, [all, ids])

  const at = (path: string, m = '') => `${base}/${path}${[m, atom && 'atom=' + encodeURIComponent(atom)].filter(Boolean).map((x, i) => (i ? '&' : '?') + x).join('')}`
  const openSet = (s: QSet) => {
    const pick = sessionIds(s, new Map(mine.map((q) => [q.id, q])), solved)
    if (!pick.length) return
    startSession(pick, `${topic.name}: ${s.kind === 'level' ? 'level ' + s.level : s.title}`, at('questions')); go('q/' + pick[0])
  }
  const inAtom = atom ? concepts.data?.find((x) => x.id === atom)?.name : undefined
  const only = atom && <p class="k-meta k-pad syl-only"><span>Only the questions on: {inAtom ? inAtom.includes('$') ? <Md text={inAtom} /> : inAtom : 'one concept'}.</span> <a class="k-txt" href={`#/${base}/questions`} onClick={(e) => { e.preventDefault(); go(`${base}/questions`, true) }}>Show the whole chapter</a></p>
  const seg = <div class="k-pad"><Seg value={tab === 'examples' ? 'sets' : tab} options={[['sets', 'Sets'], ['all', 'All questions'], ['mistakes', 'Mistakes']]}
    onChange={(t) => go(t === 'mistakes' ? at('mistakes') : at('questions', t === 'all' ? 'mode=free' : ''), true)} /></div>

  if (loading) return <>{seg}{error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={7} />}</>
  if (!mine.length && tab !== 'mistakes') return <>{seg}{only}<Blank>No questions here yet.</Blank></>

  if (tab === 'sets') {
    const cur = sets.find((s) => s.state === 'current')
    return (
      <>
        {seg}{only}
        {cur && <div class="k-pad syl-move"><Move onClick={() => openSet(cur)} title={`${cur.done ? 'Continue' : 'Start'} ${cur.kind === 'level' ? 'level ' + cur.level : cur.title.toLowerCase()}`}
          line={`${cur.kind === 'level' ? cur.title.split(': ')[1] : cur.note}, ${sessionIds(cur, new Map(mine.map((q) => [q.id, q])), solved).length} questions`} /></div>}
        <div class="syl-list">
          <Row name="3 worked examples" meta="Easy to hard, each with its solution" to={at('questions', 'mode=examples')} />
          {sets.map((s, i) => <Row name={s.title} meta={s.note} locked={s.state === 'locked'} onClick={s.state === 'locked' ? undefined : () => openSet(s)}
            gut={<Box n={s.level ?? i - 4} state={s.state === 'done' ? 'on' : s.state === 'current' ? 'next' : s.state === 'locked' ? 'lock' : undefined} />}
            fact={s.total ? `${s.done} of ${s.total}` : 'None yet'} />)}
        </div>
      </>
    )
  }

  if (tab === 'examples') {
    const ladder = mine.filter((q) => q.source !== 'official' && q.level).sort((a, b) => (a.order_in_topic ?? 0) - (b.order_in_topic ?? 0))
    const three = [1, 3, 5].map((l) => ladder.find((q) => q.level === l)).filter(Boolean) as Q[]
    return (
      <>
        {seg}{only}
        {three.length === 0 ? <Blank action={<button class="btn" onClick={() => go(at('questions'), true)}>Open the sets</button>}>No worked examples here yet.</Blank> : <>
          <div class="k-pad syl-move"><Move title={`Start: ${three.length} worked example${three.length === 1 ? '' : 's'}`} line="Easy to hard, each with its solution" onClick={() => { lineUp(three[0], three); go('q/' + three[0].id) }} /></div>
          <div class="syl-list">{three.map((q, i) => <Row n={i + 1} name={['Easy', 'Medium', 'Hard'][[1, 3, 5].indexOf(q.level!)]} meta={`${typeName(q.type)}, ${marksWord(q.marks)}. ${excerpt(q)}`} to={'q/' + q.id} onClick={() => lineUp(q, three)} />)}</div>
        </>}
      </>
    )
  }

  const on = [src, typ, year, diff, st].filter((x) => x !== 'all').length + (atom ? 1 : 0) + (shuf ? 1 : 0)
  const next = tab === 'mistakes' ? list[0] : list.find((q) => !att?.has(q.id)) ?? list.find((q) => !solved(q))
  const count = `${list.length} question${list.length === 1 ? '' : 's'}`
  return (
    <>
      {seg}{only}
      {next && <div class="k-pad syl-move"><Move title={tab === 'mistakes' ? 'Try them again' : 'Start next'} line={tab === 'mistakes' ? count : qLabel(next)} onClick={() => { lineUp(next, list); go('q/' + next.id) }} /></div>}
      {tab === 'all' && <div class="k-pad syl-tools"><span class="k-meta">{count}{shuf ? ', shuffled' : ', easiest first'}</span><button class="btn sm" onClick={() => setOpen(true)}>Filters{on > 0 && <span class="syl-n" aria-label={`, ${on} on`}>{on}</span>}</button></div>}
      {list.length > 0 ? <QList key={key + on + list.length} list={list} att={att} next={next} keep={keep} />
        : tab === 'mistakes' ? <Blank>Wrong answers collect here.</Blank> : <Blank action={<button class="btn" onClick={() => set(fresh())}>Clear the filters</button>}>No questions match these filters.</Blank>}
      {open && <FilterSheet {...{ keep, set, years, outside, showOutside, count: list.length, atom }} atoms={topic.parent_id ? concepts.data ?? [] : []} onAtom={(a) => go(`${base}/questions?mode=free${a ? '&atom=' + encodeURIComponent(a) : ''}`, true)} onClose={() => setOpen(false)} />}
    </>
  )
}

function FilterSheet({ keep, set, years, outside, showOutside, count, atom, atoms, onAtom, onClose }: { keep: Filters; set: (p: Partial<Filters>) => void; years: number[]; outside: number; showOutside: boolean; count: number; atom: string; atoms: { id: string; name: string }[]; onAtom: (a: string) => void; onClose: () => void }) {
  const pick = (label: string, value: string, change: (v: string) => void, options: [string, string][]) =>
    <Field label={label}><select value={value} onChange={(e) => change((e.target as HTMLSelectElement).value)}>{options.map(([v, l]) => <option value={v}>{l}</option>)}</select></Field>
  return (
    <Sheet title="Filters" onClose={onClose}>
      {pick('Where from', keep.src, (src) => set({ src }), [['all', 'Everything'], ['ladder', 'Practice questions'], ['pyq', 'Past papers, 2017 onwards'], ['old', 'Past papers before 2017']])}
      {pick('Question type', keep.typ, (typ) => set({ typ }), [['all', 'Any type'], ['MCQ', 'Multiple choice (one answer)'], ['MSQ', 'Select all that apply'], ['NAT', 'Numerical answer']])}
      {years.length > 0 && pick('Year', keep.year, (year) => set({ year }), [['all', 'Any year'], ...years.map((y): [string, string] => [String(y), String(y)])])}
      {pick('Difficulty', keep.diff, (diff) => set({ diff }), [['all', 'Any difficulty'], ['1-2', 'Easy'], ['3-3', 'Medium'], ['4-5', 'Hard']])}
      {pick('Your progress', keep.st, (st) => set({ st: st as Progress }), [['all', 'All questions'], ['new', 'Not tried yet'], ['wrong', 'Got wrong before'], ['starred', 'Saved by you']])}
      {atoms.length > 0 && pick('Concept', atom, onAtom, [['', 'All concepts'], ...atoms.map((x): [string, string] => [x.id, x.name.replace(/\$/g, '')])])}
      <label class="toggle compact"><span>Shuffle the order</span><input type="checkbox" checked={keep.shuf} onChange={() => set({ shuf: !keep.shuf })} /><i /></label>
      {outside > 0 && <label class="toggle compact"><span>Include {outside} questions outside the 2027 syllabus</span><input type="checkbox" checked={showOutside} onChange={() => setPrefs({ showOutside: !showOutside })} /><i /></label>}
      <div class="two sheet-btns"><button class="btn" onClick={() => set(fresh())}>Clear all</button><button class="btn primary" onClick={onClose}>Show {count}</button></div>
    </Sheet>
  )
}

/** browse?by=year: every past paper, newest first. &at=2019|CS1 is one paper. */
export function Browse({ query }: { query: URLSearchParams }) {
  const { bank, att, loading, error, reload } = useBank()
  const at = query.get('at') ?? ''
  const papers = useMemo(() => {
    const m = new Map<string, Q[]>()
    for (const q of bank ?? []) if (q.source === 'official' && q.year) { const k = `${q.year}|${q.session || q.paper}`; m.get(k)?.push(q) ?? m.set(k, [q]) }
    return [...m].sort(([a], [b]) => b.slice(0, 4).localeCompare(a.slice(0, 4)) || a.localeCompare(b))
  }, [bank])
  const years = [...new Set(papers.map(([k]) => k.slice(0, 4)))]
  const list = useMemo(() => [...(papers.find(([k]) => k === at)?.[1] ?? [])].sort((a, b) => Number(a.q_no) - Number(b.q_no) || String(a.q_no).localeCompare(String(b.q_no), undefined, { numeric: true })), [papers, at])
  const next = list.find((q) => !att?.has(q.id))
  const keep = kept.get('browse' + at) ?? kept.set('browse' + at, { ...fresh(), shown: 100 }).get('browse' + at)!
  const name = (k: string) => k.slice(5).replace(/^(CS|DA)(\d)$/, '$1 paper, session $2').replace(/^(CS|DA)$/, '$1 paper').replace('DA-sample', 'DA sample paper')
  return (
    <>
      <Header title={at ? `${at.slice(0, 4)}, ${name(at)}` : 'Past papers by year'} crumb={at ? 'Past papers by year' : 'Test'} />
      <main class="page k-flush">
        {loading ? error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={8} /> : at ? list.length === 0 ? <Blank>Nothing recorded for this paper.</Blank> : <>
          {next && <div class="k-pad syl-move"><Move title="Start next" line={qLabel(next)} onClick={() => { lineUp(next, list); go('q/' + next.id) }} /></div>}
          <QList list={list} att={att} next={next} keep={keep} />
        </> : papers.length === 0 ? <Blank>No past papers yet.</Blank> : years.map((y) => <section aria-label={y}><Sec title={y} />
          {papers.filter(([k]) => k.startsWith(y)).map(([k, qs]) => <Row flat name={name(k)} fact={`${qs.filter((q) => att?.has(q.id)).length} of ${qs.length} tried`} to={`browse?by=year&at=${encodeURIComponent(k)}`} />)}
        </section>)}
      </main>
    </>
  )
}
