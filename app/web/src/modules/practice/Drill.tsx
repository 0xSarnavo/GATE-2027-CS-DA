import { useEffect, useRef, useState } from 'preact/hooks'
import { getBank, getDrill, isQueued, postDrill } from '../../api'
import { Blank, LoadError, Move, Skeleton } from '../../kit'
import { Md } from '../../md'
import { useLayer } from '../../router'
import { Header, Icon, Seg, toast, useLoad } from '../../ui'
import { useUnsaved } from '../../update-policy'
import { Calculator } from '../test/Calculator'
import { number } from '../test/saved'

interface Item { id: string; stem: string }
/** A question that needs its figure can't be asked here, so more are drawn until there are enough. */
async function load(duration: 60 | 120): Promise<{ items: Item[]; best: number }> {
  const want = duration === 60 ? 5 : 10, out = new Map<string, Item>(), bank = new Map((await getBank().catch(() => [])).map((q) => [q.id, q]))
  let best = 0
  for (let i = 0; i < 3 && out.size < want; i++) {
    const r = await getDrill(duration); best = r.best?.best_correct ?? 0
    for (const q of r.items as Item[]) if (!/\[image\]/i.test(q.stem) && !bank.get(q.id)?.images.length) out.set(q.id, q)
  }
  return { items: [...out.values()].slice(0, want), best }
}

export default function Drill() {
  const [duration, setDuration] = useState<60 | 120>(60), [started, setStarted] = useState(0), [left, setLeft] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({}), [result, setResult] = useState<any>(null), [calc, setCalc] = useState(false), [busy, setBusy] = useState(false)
  const { data, error, reload, set } = useLoad(() => load(duration), [duration])
  const now = useRef(answers); now.current = answers
  const first = useRef<HTMLInputElement>(null)
  useLayer(calc, () => setCalc(false))
  useUnsaved(!!started || busy)
  const finish = async () => {
    if (!started || busy) return
    setStarted(0); setBusy(true); setCalc(false); window.scrollTo(0, 0)
    try { const r = await postDrill(duration, Object.entries(now.current).map(([id, answer]) => ({ id, answer }))); setResult(isQueued(r) ? { queued: true } : r) }
    catch (e: any) { toast(e?.message || 'Could not score this one. Try again.') }
    setBusy(false)
  }
  useEffect(() => {
    if (!started) return
    const tick = () => { const s = Math.max(0, duration - Math.floor((Date.now() - started) / 1000)); setLeft(s); if (!s) void finish() }
    const t = setInterval(tick, 250); return () => clearInterval(t)
  }, [started])
  const begin = () => { setAnswers({}); setResult(null); setLeft(duration); setStarted(Date.now()); setTimeout(() => first.current?.focus(), 50) }
  const again = () => { setResult(null); set(undefined); reload() }
  const best = Math.max(result?.best?.best_correct ?? 0, data?.best ?? 0)
  return <>
    <Header title={`${duration}-second drill`} onBack crumb="Test" />
    <main class="page k-flush dr">
      {!data ? error ? <LoadError error={error} retry={reload} /> : <Skeleton kind="text" rows={4} /> : !data.items.length ? <Blank>No drill questions yet.</Blank>
        : started ? <>
          <div class="dr-bar k-pad"><span class={left <= 10 ? 'ex-time low' : 'ex-time'} role="timer" aria-label={`${left} seconds left`}><b>{left} s</b> left</span><button type="button" class="k-txt" aria-pressed={calc} onClick={() => setCalc(!calc)}><Icon.calc size={20} />Calculator</button></div>
          <ol class="dr-list">{data.items.map((q, i) => <li>
            <span class="k-box" aria-hidden="true">{i + 1}</span>
            <div><Md text={q.stem} /><input ref={i ? undefined : first} type="text" inputMode="decimal" autocomplete="off" placeholder="Answer" aria-label={`Answer to question ${i + 1}`} value={answers[q.id] ?? ''} onInput={(e) => { const v = number(e.currentTarget.value); e.currentTarget.value = v; setAnswers({ ...now.current, [q.id]: v }) }} /></div>
          </li>)}</ol>
          <div class="k-pad"><button type="button" class="btn primary block" onClick={finish}>Finish</button></div>
        </> : <div class="k-pad dr-start">
          {result?.queued ? <p role="status">Saved offline. The score comes when you are back online.</p>
            : result ? <><p class="rs-score" role="status"><span class="k-display">{result.correct}</span> <b>of {data.items.length} right</b></p><p class="k-meta">{result.attempted} tried.{best > 0 && ` Your best is ${best}.`}</p></>
            : busy ? <p role="status">Counting your score.</p>
            : <><p>{data.items.length} number questions at once. Answer as many as you can, in any order.</p>
              <Seg value={String(duration) as '60' | '120'} onChange={(v) => { set(undefined); setDuration(+v as 60 | 120) }} options={[['60', '60 seconds'], ['120', '120 seconds']]} />
              {best > 0 && <p class="k-meta">Your best is {best} right.</p>}</>}
          {!busy && (result ? <Move title="Go again" line={`${data.items.length} new questions`} onClick={again} /> : <Move title="Start the drill" line={`${duration} seconds`} onClick={begin} />)}
        </div>}
    </main>
    {calc && <Calculator onClose={() => setCalc(false)} />}
  </>
}
