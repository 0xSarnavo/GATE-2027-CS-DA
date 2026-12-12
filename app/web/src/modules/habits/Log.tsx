import { useEffect, useRef, useState } from 'preact/hooks'
import { addMock, getCheckin, getCheckins, getMocks, getSubjects, isQueued, putCheckin } from '../../api'
import { Trend } from '../../charts'
import { Blank, LoadError, Row, Sec, Skeleton } from '../../kit'
import { Md } from '../../md'
import { go } from '../../router'
import { dur, Title } from '../../tasks'
import { Field, Header, Scale, Seg, Sheet, Stepper, toast, useLoad } from '../../ui'
import { useUnsaved } from '../../update-policy'
import { addDays, cx, fmtDate, today } from '../../util'
import { moduleEnabled, useModules } from '../index'
import { Opener } from '../planner/TaskList'
import { changes, toForm, type Form } from './checkin'
import { outOf100, type Mock } from './Stats'

type Tab = 'checkin' | 'mocks' | 'history'
export default function Log({ tab }: { tab?: string }) {
  useModules()
  const mocks = moduleEnabled('mocks'), t: Tab = tab === 'history' || (tab === 'mocks' && mocks) ? tab : 'checkin'
  return (
    <>
      <Header title="Log" onBack />
      <main class="page k-flush lo">
        <div class="k-pad"><Seg<Tab> value={t} onChange={(v) => go('log/' + v, true)} options={[['checkin', 'Check-in'], ...(mocks ? [['mocks', 'Mocks'] as [Tab, string]] : []), ['history', 'History']]} /></div>
        {t === 'checkin' ? <CheckIn /> : t === 'history' ? <History /> : null}
        {t === 'mocks' && <Mocks />}
      </main>
    </>
  )
}

const val = (e: Event) => (e.target as HTMLInputElement).value
const failed = (e: any) => toast(/fetch|network|offline|timeout/i.test(e?.message ?? '') ? 'You may be offline. Try again when you are connected.' : e?.message || 'Could not save it. Try again.')

// ---------- today ----------
/**
 * The day's check-in. It belongs to the day it was opened on: past midnight a half-filled one is still saved there, and says so. One without
 * changes moves on to the new day when the app comes back on screen.
 */
function CheckIn() {
  const [d, setD] = useState(() => today()), begun = useRef(false)
  useEffect(() => {
    const f = () => { if (!document.hidden && !begun.current) setD(today()) }
    document.addEventListener('visibilitychange', f); addEventListener('focus', f)
    return () => { document.removeEventListener('visibilitychange', f); removeEventListener('focus', f) }
  }, [])
  return <DayForm key={d} d={d} begun={begun} />
}
function DayForm({ d, begun }: { d: string; begun: { current: boolean } }) {
  const { data, error, reload } = useLoad(async () => { const [ci, subjects] = await Promise.all([getCheckin(d), getSubjects().catch(() => [])]); return { ci, subjects } }, [])
  const [was, setWas] = useState<Form | null>(null), [form, setF] = useState<Form | null>(null), [open, setOpen] = useState<'' | 'body' | 'mood'>(''), [busy, setBusy] = useState(false)
  useEffect(() => { if (data) { setWas(toForm(data.ci)); setF(toForm(data.ci)) } }, [data])
  const body = was && form && changes(was, form)
  begun.current = !!body; useUnsaved(!!body)
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (!data || !form) return <Skeleton rows={4} />
  const f = form, set = (p: Partial<Form>) => setF((x) => ({ ...x!, ...p }))
  const mine = f.study_minutes, auto = data.ci.auto_minutes, ids = Object.keys({ ...auto, ...mine })
  const total = ids.reduce((n, id) => n + (mine[id] ?? auto[id] ?? 0), 0), name = (id: string) => data.subjects.find((x) => x.id === id)?.name ?? id
  const save = async () => {
    if (!body) return
    setBusy(true)
    try { const r = await putCheckin(d, body); setWas(f); toast(isQueued(r) ? 'Saved offline, will sync' : 'Check-in saved') } catch (e) { failed(e) }
    setBusy(false)
  }
  const fit = [f.gym_done && 'Gym', f.revision_done && 'revision', f.sleep_hours != null && `slept ${f.sleep_hours} h`].filter(Boolean).join(', '), mood = [f.energy && `Energy ${f.energy}`, f.mood && `mood ${f.mood}`].filter(Boolean).join(', ')
  const cap = (x: string) => x && x[0].toUpperCase() + x.slice(1)
  const fold = (k: 'body' | 'mood') => setOpen(open === k ? '' : k)
  return (
    <>
      <Sec title={d === today() ? 'Study today' : `Study on ${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}`} fact={total > 0 && dur(total)} />
      <div class="k-pad lo-study">
        {ids.map((id) => (
          <div class="srow"><span><b>{name(id)}</b>{mine[id] == null && <span class="k-meta">Counted for you</span>}</span>
            <div role="group" aria-label={`${name(id)}, minutes`}><Stepper value={mine[id] ?? auto[id]} step={15} onChange={(v) => { const n = { ...mine, [id]: v }; if (!v) delete n[id]; set({ study_minutes: n }) }} /></div></div>
        ))}
        {ids.length > 0 && <p class="k-meta">Minutes. {Object.keys(auto).length > 0 && 'Time in the app counts by itself. Change a number to use your own.'}</p>}
        <select aria-label="Add a subject" value="" onChange={(e) => { const id = val(e); if (id) set({ study_minutes: { ...mine, [id]: 30 } }) }}>
          <option value="">Add a subject</option>{data.subjects.filter((x) => !ids.includes(x.id)).map((x) => <option value={x.id}>{x.name}</option>)}
        </select>
      </div>
      <div class="lo-folds">
        <div class={cx('tdy-more', open === 'body' && 'open')}><Opener flat name="Gym, revision and sleep" meta={cap(fit) || 'Optional'} open={open === 'body'} onClick={() => fold('body')} />
          {open === 'body' && <div class="k-pad lo-in">
            <label class="toggle"><span>Gym done</span><input type="checkbox" checked={f.gym_done} onChange={() => set({ gym_done: !f.gym_done })} /><i /></label>
            <label class="toggle"><span>Revision done</span><input type="checkbox" checked={f.revision_done} onChange={() => set({ revision_done: !f.revision_done })} /><i /></label>
            <div class="srow"><span><b>Sleep, in hours</b>{f.sleep_hours == null && <span class="k-meta">Not logged yet</span>}</span><div role="group" aria-label="Hours of sleep"><Stepper value={f.sleep_hours ?? 7} step={0.5} max={14} onChange={(v) => set({ sleep_hours: v })} /></div></div>
            {f.sleep_hours == null && <p><button type="button" class="k-txt" onClick={() => set({ sleep_hours: 7 })}>Log 7 hours</button></p>}
          </div>}</div>
        <div class={cx('tdy-more', open === 'mood' && 'open')}><Opener flat name="Energy and mood" meta={cap(mood) || 'Optional'} open={open === 'mood'} onClick={() => fold('mood')} />
          {open === 'mood' && <div class="k-pad lo-in"><Scale label="Energy" value={f.energy} onChange={(n) => set({ energy: n })} /><Scale label="Mood" value={f.mood} onChange={(n) => set({ mood: n })} /></div>}</div>
      </div>
      <div class="k-pad lo-end">
        <Field label="Note"><textarea rows={3} value={f.notes} onInput={(e) => set({ notes: val(e) })} placeholder="How did the day go?" /></Field>
        <button type="button" class="btn primary block" disabled={busy || !body} onClick={save}>Save check-in</button>
      </div>
    </>
  )
}

// ---------- mocks ----------
interface MockRow extends Mock { year?: number; session?: string; accuracy_percent?: number | null; attempted_marks?: number | null; time_issue?: string | null; notes?: string | null }
const TIME: Record<string, string> = { 'ran out': 'ran out of time', 'slow start': 'slow start', 'rushed end': 'rushed end' }
function Mocks() {
  const { data, error, loading, reload } = useLoad(() => getMocks() as Promise<MockRow[]>, [])
  const [adding, setAdding] = useState(false)
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (loading || !data) return <Skeleton rows={4} />
  const rows = [...data].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  return (
    <>
      {(['CS', 'DA'] as const).map((p) => {
        const ms = rows.filter((m) => m.paper === p && m.raw_score != null).reverse()
        return ms.length > 1 && <section><Sec title={`${p} mock scores`} fact="out of 100" /><div class="k-pad"><Trend points={ms.map((m) => ({ label: fmtDate(m.date, { day: 'numeric', month: 'short' }), score: outOf100(m) }))}
          say={`${p} mock scores out of 100. ${ms.map((m) => `${fmtDate(m.date)}: ${Math.round(outOf100(m) * 10) / 10}`).join('. ')}.`} /></div></section>
      })}
      {rows.length > 0 && <><Sec title="Papers" fact="marks" />
        <div>{rows.map((m) => <Row n={m.raw_score == null ? undefined : Math.round(m.raw_score)} gut="" name={<Title s={m.label || [m.paper, m.year, m.session].filter(Boolean).join(' ')} />} fact={`of ${m.max_score ?? 100}`}
          meta={<>{[fmtDate(m.date), m.accuracy_percent != null && `${m.accuracy_percent}% of answers right`, m.attempted_marks != null && `${m.attempted_marks} marks tried`, m.time_issue && (TIME[m.time_issue] ?? m.time_issue)].filter(Boolean).join(', ')}{m.notes && <span class="lo-note"><Md text={m.notes} /></span>}</>} />)}</div></>}
      {rows.length === 0 && <p class="k-pad lo-none">No mock scores yet. Full mocks and past papers you finish in the app show up here by themselves.</p>}
      <p class="k-pad lo-end"><button type="button" class={rows.length ? 'btn' : 'btn primary'} aria-haspopup="dialog" onClick={() => setAdding(true)}>Add a score</button></p>
      {adding && <MockForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />}
    </>
  )
}
function MockForm({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<any>({ date: today(), paper: 'CS', year: '', session: '', raw_score: '', attempted_marks: '', accuracy_percent: '', time_issue: '', t1: '', t2: '', t3: '', notes: '' }), [busy, setBusy] = useState(false)
  const s = (k: string) => (e: Event) => setF({ ...f, [k]: val(e) })
  const save = async () => {
    const n = (v: string) => (v === '' ? null : +v)
    const body = { date: f.date, paper: f.paper, year: n(f.year), session: f.session || null, raw_score: n(f.raw_score), max_score: 100, attempted_marks: n(f.attempted_marks),
      accuracy_percent: n(f.accuracy_percent), time_issue: f.time_issue || null, topics_to_revise: [f.t1, f.t2, f.t3].filter(Boolean), notes: f.notes || null,
      label: `${f.paper} ${f.year} ${f.session}`.trim() }
    setBusy(true)
    try { const r = await addMock(body); toast(isQueued(r) ? 'Saved offline, will sync' : 'Score saved'); onDone() } catch (e) { failed(e); setBusy(false) }
  }
  return (
    <Sheet title="Add a score" onClose={onClose}>
      <div class="lo-form">
        <div class="two">
          <Field label="Paper"><select value={f.paper} onChange={s('paper')}><option value="CS">CS</option><option value="DA">DA</option><option value="GA">Aptitude only</option><option value="sectional">One section</option></select></Field>
          <Field label="Date"><input type="date" value={f.date} onInput={s('date')} /></Field>
          <Field label="Score out of 100"><input type="number" inputMode="decimal" value={f.raw_score} onInput={s('raw_score')} /></Field>
          <Field label="Marks tried"><input type="number" inputMode="decimal" value={f.attempted_marks} onInput={s('attempted_marks')} /></Field>
          <Field label="Paper of year"><input type="number" inputMode="numeric" value={f.year} onInput={s('year')} placeholder="2024" /></Field>
          <Field label="Session"><input type="text" value={f.session} onInput={s('session')} placeholder="S1" /></Field>
          <Field label="Right answers, %"><input type="number" inputMode="decimal" value={f.accuracy_percent} onInput={s('accuracy_percent')} /></Field>
          <Field label="Time"><select value={f.time_issue} onChange={s('time_issue')}><option value="">No trouble</option><option value="ran out">Ran out of time</option><option value="slow start">Slow start</option><option value="rushed end">Rushed end</option></select></Field>
        </div>
        <div class="field" role="group" aria-label="Up to 3 topics to revise"><span>Up to 3 topics to revise</span>{['t1', 't2', 't3'].map((k, i) => <input type="text" aria-label={`Topic ${i + 1}`} value={f[k]} onInput={s(k)} />)}</div>
        <Field label="Note"><textarea rows={2} value={f.notes} onInput={s('notes')} /></Field>
        <button type="button" class="btn primary block" disabled={f.raw_score === '' || !f.date || busy} onClick={save}>Save score</button>
      </div>
    </Sheet>
  )
}

// ---------- history ----------
/** Days with something in them. A day without a check-in is not a row. */
function History() {
  const t = today()
  const { data, error, loading, reload } = useLoad(() => getCheckins(addDays(t, -45), t), [])
  if (error && !data) return <LoadError error={error} retry={reload} />
  if (loading || !data) return <Skeleton rows={5} />
  const facts = (c: any) => [c.gym_done && 'gym', c.revision_done && 'revision', c.sleep_hours != null && `slept ${c.sleep_hours} h`, c.energy != null && `energy ${c.energy}`, c.mood != null && `mood ${c.mood}`].filter(Boolean).join(', ')
  const rows = [...data].filter((c) => c.study_minutes_total > 0 || facts(c) || c.notes).sort((a, b) => b.date.localeCompare(a.date))
  if (!rows.length) return <Blank action={<button type="button" class="btn" onClick={() => go('log/checkin', true)}>Open check-in</button>}>No check-ins yet. Save one and the day shows up here.</Blank>
  const months = [...new Set(rows.map((c) => c.date.slice(0, 7)))]
  return <>{months.map((m) => <section><Sec title={fmtDate(m + '-01', { month: 'long', year: m.slice(0, 4) === t.slice(0, 4) ? undefined : 'numeric' })} />
    {rows.filter((c) => c.date.startsWith(m)).map((c) => {
      const f = facts(c), head = c.study_minutes_total > 0 ? `${dur(c.study_minutes_total)} of study` : f ? f[0].toUpperCase() + f.slice(1) : 'Note'
      return <Row key={c.date} gut={<span class="pln-d">{fmtDate(c.date, { weekday: 'short' })}<span>{+c.date.slice(8)}</span></span>} name={head}
        meta={<>{c.study_minutes_total > 0 && f && <span>{f[0].toUpperCase() + f.slice(1)}</span>}{c.notes && <span class="lo-note"><Md text={c.notes} /></span>}</>} />
    })}</section>)}</>
}
