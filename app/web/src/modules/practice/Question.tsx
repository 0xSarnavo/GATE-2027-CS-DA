import { usePrefs } from '../../store'
import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { useActiveStudy } from '../../active-time'
import { getAttempts, getConcepts, getQuestion, getTopics, postAttempt, patchAttempt, flagQuestion, getBookmarks, setBookmark, getQuestionVideo, type AttemptRec } from '../../api'
import { Header, Loading, useLoad, toast, Icon, Confetti, Sheet, plainText } from '../../ui'
import { cx, dayDiff, mmss, today } from '../../util'
import { go, back, setQuestionTopic, useLayer } from '../../router'
import { useOnScreen } from '../../on-screen'
import { gradeLocal, prettyAnswer, sortedKeys, answerKeys } from '../../grade'
import { Md, Layered } from '../../md'
import { nextAfter, queuePos, getSession, inSession, recordResult, startSession, xpFor, xpTotal, levelOf } from '../../queue'
import { qLabel, qTitle, typeName } from './Practice'
import { LEVELS } from './path'
import type { ErrorType, Q, Topic } from '../../types'
import { openVideo } from '../learn/VideoPlayer'
import { Blank, Cells, Move, Row, Segs, useMarks } from '../../kit'
import { useUnsaved } from '../../update-policy'
import { afterAnswer, marks, paperSheet, toNextCell, type SubjectRow } from '../../marks'
import { Go, Txt } from '../syllabus/data'
import { HelpSheet } from '../learn/Help'
import { onward } from '../learn/onward'

const ERRORS: [ErrorType, string, string][] = [['concept', 'Concept', 'I did not know the idea'], ['calculation', 'Calculation', 'Right method, a slip in the working'], ['reading', 'Misread', 'I read the question wrong'], ['time', 'Time', 'I was rushing'], ['guess', 'Guess', 'I did not really know']]

export default function QuestionRoute({ id }: { id: string; query: URLSearchParams }) {
  return id === 'done' ? <SessionSummary /> : <QuestionScreen id={id} />
}

function QuestionScreen({ id }: { id: string }) {
  const { data: q, error, loading, reload } = useLoad(() => getQuestion(id), [id])
  useEffect(() => { if (q) setQuestionTopic(q.id, q.topic_id) }, [q]) // so that Back knows its chapter
  if (loading || !q) return <><Header title="Question" mid={<span />} /><main class="page"><Loading error={error} retry={reload} /></main></>
  const nxt = nextAfter(id)
  const sess = inSession(id) ? getSession() : null
  // last question of a session: continue to the summary (if anything was answered), otherwise just leave
  const onNext = nxt ? () => go('q/' + nxt, true) : sess ? () => (Object.keys(getSession()?.results ?? {}).length ? go('q/done', true) : back()) : undefined
  return <QuestionView key={q.id} q={q} onNext={onNext} nextLabel={nxt ? 'Next question' : 'Finish'} onExit={() => back()}
    onResult={(ok, info) => { if (sess) recordResult(q.id, { correct: ok, timeS: info.timeS, hint: info.hint, label: qLabel(q) }) }} />
}

export function QuestionView({ q, onNext, onExit, onResult, nextLabel = 'Next question' }: {
  q: Q; onNext?: () => void; onExit: () => void; onResult?: (correct: boolean, info: { timeS: number; hint: boolean }) => void; nextLabel?: string
}) {
  useActiveStudy(q.topic_id)
  const [sel, setSel] = useState<string[]>([])
  const [nat, setNat] = useState('')
  const [res, setRes] = useState<{ correct: boolean; given: string; self: boolean } | null>(null)
  const [selfGrade, setSelfGrade] = useState(false) // no answer key: solution shown, waiting for "I got it right / wrong"
  const [hintsShown, setHints] = useState(0)
  const [et, setEt] = useState<ErrorType | null>(null)
  const [panel, setPanel] = useState<'help' | 'wrong' | null>(null)
  const [low, setLow] = useState(false) // reading the solution: the feedback sheet steps aside, only its button stays
  const count = useGain(q), [gain, setGain] = useState<Gain | undefined>()
  const [zoom, setZoom] = useState<string | null>(null)
  useLayer(!!zoom, () => setZoom(null))
  const [flagged, setFlagged] = useState(q.needs_review)
  const watch = useOnScreen(), frozen = useRef(0) // the seconds it took, without the time the phone was locked
  const attemptId = useRef<Promise<string> | null>(null)
  const [, tick] = useState(0)
  const revealed = !!res || selfGrade
  useUnsaved(!res && (selfGrade || sel.length > 0 || !!nat))
  const revealEl = useRef<HTMLDivElement>(null); const solutionEl = useRef<HTMLDivElement>(null); const hintsEl = useRef<HTMLDivElement>(null); const contBtn = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (res) setTimeout(() => contBtn.current?.focus({ preventScroll: true }), 120) }, [!!res])
  useEffect(() => { if (low) (solutionEl.current ?? revealEl.current)?.scrollIntoView({ block: 'start', behavior: smooth() }) }, [low])
  useEffect(() => { if (revealed) return; const i = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(i) }, [revealed])

  const elapsed = revealed ? frozen.current : Math.floor(watch.read() / 1000)
  const given = q.type === 'NAT' ? nat.trim() : sortedKeys(sel.join(','))
  const canSubmit = !q.has_key || (q.type === 'NAT' ? given !== '' && Number.isFinite(Number(given.replace(/,/g, ''))) : sel.length > 0)

  const prefs = usePrefs()
  const record = (correct: boolean, self: boolean) => {
    if (prefs.haptics) navigator.vibrate?.(correct ? 12 : [12, 40, 12])
    setRes({ correct, given, self }); setSelfGrade(false); setGain(count(correct))
    attemptId.current = postAttempt({ question_id: q.id, given_answer: given, time_s: frozen.current, correct, used_hint: hintsShown > 0, self_graded: self })
    attemptId.current.catch(() => toast('Could not record attempt'))
    onResult?.(correct, { timeS: frozen.current, hint: hintsShown > 0 })
  }
  const submit = () => {
    frozen.current = Math.floor(watch.read() / 1000)
    if (!q.has_key) { setSelfGrade(true); return }
    record(gradeLocal(q, given), false)
  }
  const pickEt = (e: ErrorType) => {
    setEt(e); setPanel(null)
    attemptId.current?.then((id) => patchAttempt(id, { error_type: e })).catch(() => toast('Could not save the reason'))
  }
  const pick = (k: string) => setSel((s) => (q.type === 'MCQ' ? [k] : s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))
  const keys = q.options.length ? q.options.map((o) => o.key) : ['A', 'B', 'C', 'D']
  const localImgs = q.images.filter((x) => !/^https?:/.test(x)), remoteImgs = q.images.filter((x) => /^https?:/.test(x))
  const hasImg = localImgs.length > 0
  const pos = queuePos(q.id)
  const curated = useLoad(() => getQuestionVideo(q.id).catch(() => ({video:null})), [q.id])
  const selectedVideo = curated.data?.video
  const video = selectedVideo || (q.video_url ? { url: q.video_url, start_s: q.video_start_s || 0, title: 'Question video' } : null)
  const isCorrectKey = (k: string) => revealed && q.has_key && answerKeys(q).has(k)
  const bm = useLoad(getBookmarks, [])
  const starred = !!bm.data?.has(q.id)
  const toggleStar = () => { bm.set((s) => { const n = new Set(s ?? []); starred ? n.delete(q.id) : n.add(q.id); return n }); setBookmark(q.id, !starred).catch(() => { toast('Could not save bookmark'); bm.reload() }) }
  const hintsLeft = q.hints.length - hintsShown
  const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth') as ScrollBehavior
  const key = !hasImg && q.type === 'MCQ' ? q.options.find((o) => o.key === q.answer) : undefined
  const why = q.answer === 'MTA' ? 'Everyone got the marks for this one in the exam.' : oneLineWhy(q) || (res?.correct && !res.self ? `The answer is ${prettyAnswer(q)}.` : '')
  // arrow keys walk the options; in a single choice the one they land on is picked
  const walk = (e: KeyboardEvent) => {
    const d = /^Arrow(Down|Right)$/.test(e.key) ? 1 : /^Arrow(Up|Left)$/.test(e.key) ? -1 : 0, all = [...(e.currentTarget as HTMLElement).querySelectorAll('button')], at = all.indexOf(e.target as HTMLButtonElement)
    if (!d || at < 0 || e.altKey || e.metaKey || e.ctrlKey) return
    e.preventDefault(); const to = (at + d + all.length) % all.length; all[to].focus(); if (q.type === 'MCQ') pick(keys[to])
  }

  return (
    <>
      <Header title={qTitle(q)} onBack={onExit}
        mid={pos && pos[1] > 1 && pos[1] <= 20 ? <Segs i={revealed ? pos[0] + .5 : pos[0]} n={pos[1]} label={`Question ${pos[0]} of ${pos[1]}`} /> : <span />}
        right={<span class="qmeta-r">
          {prefs.timed && <span class="timer" role="timer" aria-label={`Elapsed time ${mmss(elapsed)}`}>{mmss(elapsed)}</span>}
          <button class="icon-btn" aria-pressed={starred} aria-label={starred ? 'Remove from saved questions' : 'Save this question'} onClick={toggleStar}>{starred ? <Icon.starFill /> : <Icon.star />}</button>
        </span>} />
      <main class={cx('page q study', revealed && 'revealed', low && 'low')}>
        <p class="qmeta">{[pos && pos[1] > 1 && `Question ${pos[0]} of ${pos[1]}.`, `${typeName(q.type)}, ${q.marks} mark${q.marks > 1 ? 's' : ''}.`, q.level && `Level ${q.level}: ${LEVELS[q.level - 1]}.`,
          q.outside_syllabus && 'Outside the 2027 syllabus.', !q.has_key && 'No answer key yet.', q.answer_check === 'disagrees' && 'Answer key disputed.', flagged && 'Flagged for review.'].filter(Boolean).join(' ')}</p>

        {localImgs.map((src) => (
          <button class="zoomwrap" onClick={() => setZoom(src)} aria-label="Open image full screen">
            <img class="qimg" src={src} alt={`Question ${q.q_no ?? ''}`} />
            <small>Tap to zoom</small>
          </button>
        ))}
        {!hasImg && <Md text={q.stem} class="stem" />}
        {remoteImgs.map((src) => <img class="qimg remote" src={src} loading="lazy" referrerpolicy="no-referrer" alt="Figure" onError={(e) => { (e.target as HTMLElement).style.display = 'none' }} />)}
        {hasImg && q.stem && !q.garbled && (
          <details class="textver"><summary>Text version</summary><Md text={q.stem} class="stem" />
            {q.options.map((o) => <div><b>{o.key}.</b> <Md text={o.text} /></div>)}</details>
        )}

        {q.type === 'NAT' ? (
          <div class="nat">
            <label for="nat">Your answer (a number)</label>
            <input id="nat" type="text" inputMode="decimal" autocomplete="off" disabled={revealed} value={nat}
              onInput={(e) => setNat((e.target as HTMLInputElement).value.replace(/[^0-9.\-eE]/g, ''))} placeholder="e.g. 12.5"
              onKeyDown={(e) => e.key === 'Enter' && canSubmit && !revealed && submit()} />
          </div>
        ) : (
          <div class={cx('opts', hasImg && 'keys')} role={q.type === 'MCQ' ? 'radiogroup' : 'group'} aria-label="Options" onKeyDown={walk}>
            {keys.map((k) => {
              const o = q.options.find((x) => x.key === k)
              const on = sel.includes(k), stop = q.type !== 'MCQ' || on || (!sel.length && k === keys[0])
              return (
                <button class={cx('opt', on && 'on', isCorrectKey(k) && 'right', res && q.has_key && on && !isCorrectKey(k) && 'wrong')}
                  disabled={revealed} tabIndex={stop ? 0 : -1} role={q.type === 'MCQ' ? 'radio' : 'checkbox'} aria-checked={on} onClick={() => pick(k)}>
                  <span class="k">{isCorrectKey(k) ? <Icon.check size={18} /> : res && q.has_key && on ? <Icon.close size={18} /> : k}</span>{!hasImg && o && <Md text={o.text} />}
                  {isCorrectKey(k) && <span class="sr">{k}: correct answer</span>}{res && q.has_key && on && !isCorrectKey(k) && <span class="sr">{k}: your answer, incorrect</span>}
                </button>
              )
            })}
            {q.type === 'MSQ' && !revealed && <small class="muted">Select all that apply.</small>}
          </div>
        )}

        {hintsShown > 0 && (
          <div class="hints" ref={hintsEl} aria-live="polite">
            {q.hints.slice(0, hintsShown).map((h, i) => <div class="hint-card"><b>Hint {i + 1} of {q.hints.length}</b><Md text={h} /></div>)}
          </div>
        )}
        {!revealed && <div class="k-links">
          {hintsLeft > 0 && <button class="k-txt" onClick={() => setHints(hintsShown + 1)}>{hintsShown === 0 ? 'Need a hint?' : 'Another hint?'}</button>}
          <button class="k-txt" aria-haspopup="dialog" onClick={() => setPanel('help')}>Help</button>
        </div>}

        {revealed && (
          <div class="reveal" ref={revealEl}>
            {!res && (
              <div class="verdict neutral" role="status">
                <b>No answer key yet</b>
                <span>{q.solution || q.quick_method || q.explanation ? 'Compare your work with the solution below, then mark yourself.' : 'There is no solution here yet either. Ask ChatGPT or Claude from Help, then mark yourself.'}</span>
              </div>
            )}
            {q.answer_check === 'disagrees' && (
              <div class="note warn" role="alert"><b>Our re-solve disagrees with the key.</b> <Md text={q.answer_check_note}/></div>
            )}
            {q.answer_check === 'unsure' && <div class="note">We could not fully confirm this key. <Md text={q.answer_check_note}/></div>}
            {/* one line of why is in the feedback; the rest waits until it is asked for, except where it is needed to mark yourself */}
            {(low || selfGrade || res?.self) && <div class="q-sol" ref={solutionEl}>
              <Section title="Quick way to solve" focus={q.quick_method} full={q.quick_method_full} />
              <Section title="Solution" focus={q.solution} full={q.solution_full} />
              <Section title="Concept" focus={q.explanation} full={q.explanation_full} />
              <Section title="Trap" focus={q.trap_note?.replace(/^\*\*Trap:\*\*\s*/, '')} full={q.trap_note_full?.replace(/^\*\*Trap:\*\*\s*/, '')} />
            </div>}
            <p class="k-meta">{[q.has_key && q.answer !== 'MTA' && `The answer is ${prettyAnswer(q)}.`, res?.given && `Your answer: ${res.given.replace(/,/g, ', ')}.`, SOURCE[q.source === 'generated' ? 'generated' : q.answer_source ?? ''],
              q.answer_check === 'agrees' && q.source !== 'generated' && 'We solved it again and got the same.', q.syllabus_note].filter(Boolean).join(' ')}</p>
            <div class="k-links">
              {video && <button class="k-txt" onClick={() => openVideo(video)}>Watch video</button>}
              {q.discussion_url && /^https?:\/\//i.test(q.discussion_url) && <a class="k-txt" href={q.discussion_url} target="_blank" rel="noopener noreferrer">Discussion</a>}
              <button class="k-txt" aria-haspopup="dialog" onClick={() => setPanel('help')}>Help</button>
              {res && !res.correct && <button class="k-txt" aria-haspopup="dialog" onClick={() => setPanel('wrong')}>What went wrong?</button>}
              {!flagged && <button class="k-txt" onClick={() => { setFlagged(true); flagQuestion(q.id).then(() => toast('Flagged for review')).catch(() => { setFlagged(false); toast('Could not save it. Try again.') }) }}>Flag answer as wrong</button>}
            </div>
          </div>
        )}
      </main>

      {res ? (
        <div class={cx('fsheet study', res.correct ? 'ok' : 'bad', low && 'low')} role="status" aria-live="polite">
          <div class="fs-h">
            <span class="fs-ic">{res.correct ? <Icon.check size={16} /> : <Icon.close size={16} />}</span>
            <h2>{res.self ? (res.correct ? 'Marked right' : 'Marked wrong') : res.correct ? 'Correct' : <Md class="fs-a" text={`The answer is ${prettyAnswer(q)}${key && plainText(key.text).length <= 32 && !/\n|```/.test(key.text) ? `, ${key.text}` : ''}`} />}</h2>
          </div>
          {why && !res.self && <div class="fs-why"><Md text={why} /></div>}
          {gain && <GainRow {...gain} />}
          <div class="fs-links k-links">
            <button class="k-txt" onClick={() => setLow(true)}>See the full solution</button>
            {!res.correct && <button class="k-txt" aria-haspopup="dialog" onClick={() => setPanel('wrong')}>{et ? `Reason: ${ERRORS.find(([v]) => v === et)?.[1].toLowerCase()}` : 'What went wrong?'}</button>}
          </div>
          <button ref={contBtn} class="btn primary" onClick={() => { onNext ? onNext() : onExit() }}>{onNext ? nextLabel : 'Finish'}</button>
        </div>
      ) : (
        <div class="actionbar">
          {selfGrade ? (
            <>
              <button class="btn grow" onClick={() => record(false, true)}>I got it wrong</button>
              <button class="btn grow" onClick={() => record(true, true)}>I got it right</button>
            </>
          ) : (
            <>
              <button class="k-txt" onClick={() => { onNext ? onNext() : onExit() }}>Skip</button>
              <button class="btn primary grow" disabled={!canSubmit} onClick={submit}>{q.has_key ? 'Check' : 'Show the solution'}</button>
            </>
          )}
        </div>
      )}
      {panel === 'help' && <HelpSheet onClose={() => setPanel(null)} about={{ kind: 'question', id: q.id, query: q.stem, text: [q.stem, ...q.options.map((o) => `${o.key}. ${o.text}`)].join('\n') }} />}
      {panel === 'wrong' && <Sheet title="What went wrong?" onClose={() => setPanel(null)}><div>{ERRORS.map(([v, l, say]) => <Row flat name={l} meta={say} sel={et === v} onClick={() => pickEt(v)} />)}</div></Sheet>}
      {zoom && (
        <div class="lightbox" onClick={() => setZoom(null)}>
          <button class="btn sm close" aria-label="Close">Close</button>
          <div class="lb-scroll" onClick={(e) => e.stopPropagation()}><img src={zoom} alt="Question, zoomed" /></div>
        </div>
      )}
    </>
  )
}

/** One line of why for the feedback sheet: the quick method, which is about this very question, else the first sentence that explains it. */
function oneLineWhy(q: Q): string {
  const quick = q.quick_method?.replace(/^\s*[-*]\s+/gm, '').replace(/\$\$/g, '$').replace(/\s*\n\s*/g, ' ').trim()
  if (quick && quick.length <= 200 && !quick.includes('```')) return quick
  const paras = [q.explanation, q.quick_method, q.solution].filter(Boolean).join('\n\n').split(/\n\s*\n/)
  for (const para of paras) {
    const sentences = para.replace(/^[-*]\s+/gm, '').match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? []
    for (const raw of sentences) {
      const one = raw.trim()
      if (one.endsWith('?') || one.length < 25 || one.length > 170 || (one.match(/\$/g)?.length ?? 0) % 2) continue
      return one
    }
  }
  return ''
}

function Section({ title, focus, full }: { title: string; focus?: string; full?: string }) {
  if (!focus && !full) return null
  return <section class="q-part"><h2>{title}</h2><Layered focus={focus} full={full} /></section>
}

const SOURCE: Record<string, string> = { official: 'From the official key.', 'official-key': 'From the official key.', community: 'From a community discussion, not the official key.', external: 'From another website, not checked.', generated: 'An original practice question, solved twice.' }

// ---------- what an answer does to the paper ----------
interface Gain { rise: number; row: SubjectRow }
/** Counted here and not read back from the server, which may be a moment behind or out of reach. */
const live = { t0: 0, last: undefined as Topic[] | undefined, topics: new Map<string, Topic>(), gains: new Map<string, SubjectRow>(), warm: false, tried: undefined as Promise<Map<string, AttemptRec>> | undefined }

/** The chapters with the answers of this visit in them, where those are ahead of the server. */
const withLive = (topics: Topic[]) => { const done = (t?: Topic) => t?.progress?.questions_done ?? 0; return topics.map((t) => { const l = live.topics.get(t.id); return l && done(l) >= done(t) ? l : t }) }
function useGain(q: Q): (correct: boolean) => Gain | undefined {
  const { topics, weightage, paper } = useMarks(), s = inSession(q.id) ? getSession() : null
  if ((s?.t0 ?? 0) !== live.t0) Object.assign(live, { t0: s?.t0 ?? 0, gains: new Map(), warm: false, tried: undefined })
  // earlier answers, read before this one is sent; once per session
  const before = useLoad(() => (s ? live.tried ??= getAttempts() : getAttempts()), [q.id]).data
  return (correct) => {
    if (!topics || !weightage) return
    const now = withLive(topics)
    const last = now.reduce((d, t) => (t.progress?.last_studied_on ?? '') > d ? t.progress!.last_studied_on! : d, '')
    if (!last || dayDiff(last, today()) >= 7) live.warm = true
    const tried = { question_id: q.id, correct, at: new Date().toISOString() }
    // the earlier answers are not here yet: this one may have been right before, so nothing is claimed for it
    if (!before) { void live.tried?.then((m) => m.set(q.id, tried)); return }
    const r = afterAnswer(now, weightage, paper, q, before.get(q.id), correct), own = r.topics.find((t) => t.id === q.topic_id)
    if (own) live.topics.set(own.id, own)
    live.last = r.topics
    before.set(q.id, tried)
    if (r.rise > 0 && r.row) { live.gains.set(r.row.id, r.row); return { rise: r.rise, row: r.row } }
  }
}

/** The cells this answer covered, the one that comes next, and where the subject stands. */
function GainRow({ rise, row }: Gain) {
  const left = row.cells - row.filled
  return <div class="k-gain"><Cells size="lg" n={rise + Math.min(2, left)} on={rise} next={left > 0} fill /><span><b>{rise} mark{rise === 1 ? '' : 's'} covered.</b> {row.name}, {row.filled} of {row.cells}.</span></div>
}

/** What Continue opens, in the words the hub uses for the same step. */
function useNextStep(to?: string): { title: any; line?: string } {
  const [, ch, atom] = to?.split('/') ?? []
  const names = useLoad(() => Promise.all([getConcepts(), getTopics()]).catch(() => null), []).data
  const own = names?.[0].items.filter((c) => c.topic_id === ch) ?? [], i = own.findIndex((c) => c.atom_id === atom), chapter = names?.[1].find((t) => t.id === ch)?.name
  if (to?.startsWith('learn/') && i >= 0) return { title: <>Continue <Txt s={own[i].name} /></>, line: `Concept ${i + 1} of ${own.length}, about 5 min` }
  return { title: 'Continue', line: to?.startsWith('syllabus/') && chapter ? `Back to ${chapter}` : undefined }
}

const SubjectCells = ({ row, children }: { row: SubjectRow; children: ComponentChildren }) => <div class="k-pad sum-gain"><Cells n={row.cells} on={row.filled} half={row.half} stale={row.stale} /><p>{children}</p></div>
/** No mark was covered this time: the subject of the last question, and what its next cell takes. Nothing for Foundations and chapters without marks. */
function Ahead({ id }: { id: string }) {
  const m = useMarks(), topic = useLoad(() => getQuestion(id).then((q) => q.topic_id), [id]).data
  const topics = m.topics ? withLive(m.topics) : live.last, ch = topics?.find((t) => t.id === topic)
  if (!topics || !ch || !m.weightage || marks(ch, m.paper, m.weightage) <= 0) return null
  const row = paperSheet(m.paper, topics, m.weightage, today())?.rows.find((r) => r.id === ch.parent_id), n = toNextCell(ch, topics, m.paper, m.weightage)
  return row ? <SubjectCells row={row}>{n ? `${n} more right answer${n === 1 ? ' fills' : 's fill'} the next cell of ${row.name}.` : `${row.name}: ${row.filled} of ${row.cells} marks covered`}</SubjectCells> : null
}

/** End of a session: the score, what it added, and one button that goes on. */
function SessionSummary() {
  const s = getSession()
  const rs = s ? s.ids.filter((i) => s.results[i]).map((i) => ({ id: i, ...s.results[i] })) : []
  const next = useNextStep(s?.back)
  const right = rs.filter((r) => r.correct).length, wrong = rs.length - right
  const time = rs.reduce((n, r) => n + r.timeS, 0)
  const xp = rs.reduce((n, r) => n + xpFor(r), 0)
  const here = !!s && s.t0 === live.t0, gains = here ? [...live.gains.values()] : [], party = right > 0 && (gains.length > 0 || (here && live.warm))
  const level = levelOf(xpTotal()), up = level > levelOf(xpTotal() - xp)
  useEffect(() => { if (up) toast(`Level ${level}`) }, [])
  if (!s || !rs.length) return <><Header mid={<span />} title="Session" /><main class="page k-flush"><Blank action={<div class="k-links"><Go to="syllabus">Open the Syllabus</Go></div>}>There is no finished session to show.</Blank></main></>
  return (
    <>
      <Header mid={rs.length > 1 && rs.length <= 20 ? <Segs i={rs.length + 1} n={rs.length} label="Session finished" /> : <span />} />
      <main class="page k-flush sum">
        <Confetti fire={party} />
        <div class="k-pad"><h1>{right} of {rs.length} right</h1></div>
        {gains.map((g) => <SubjectCells row={g}>{g.name}: {g.filled} of {g.cells} marks covered</SubjectCells>)}
        {!gains.length && <Ahead id={rs[rs.length - 1].id} />}
        <div class="sum-rows">
          <Row flat name="Time" count={mmss(time)} />
          <Row flat name="Points" count={`+${xp}`} />
          {wrong > 0 && <Row flat name="Added to mistakes" count={wrong} />}
        </div>
        <div class="k-pad sum-do">
          <Move title={next.title} line={next.line} onClick={() => onward(s.back)} />
          {wrong > 0 && <button class="btn block" onClick={() => { const ids = rs.filter((r) => !r.correct).map((r) => r.id); startSession(ids, 'Redo', s.back); go('q/' + ids[0], true) }}>Redo the {wrong === 1 ? 'wrong one' : `${wrong} wrong ones`}</button>}
          <p class="k-links"><button type="button" class="k-txt" onClick={() => go('today', true)}>Done for today</button></p>
        </div>
      </main>
    </>
  )
}
