import { useEffect, useRef, useState } from 'preact/hooks'
import { get, getCards, postScore, reviewCard } from '../api'
import { Blank, LoadError, Row, Skeleton } from '../kit'
import { Md } from '../md'
import { go, back } from '../router'
import { usePrefs } from '../store'
import { Header, plainText, toast, useLoad } from '../ui'
import { arr, cx, mmss, shuffle } from '../util'

interface Tile { key: string; card_id: string; text: string; side: 'l' | 'r' }
interface Pair { card_id: string; left: string; right: string }

async function loadPairs(topic: string | undefined, n: number): Promise<Pair[]> {
  try {
    const r = await get(`/games/pairs?n=${n}${topic ? '&topic_id=' + topic : ''}`)
    const p = arr<Pair>(r, 'round').length ? arr<Pair>(r, 'round') : arr<Pair>(r, 'items')
    if (p.length >= 3) return p.slice(0, n)
  } catch { /* offline: made from the cards on this device */ }
  const cards = await getCards(topic)
  const ok = cards.filter((c) => c.kind === 'pair' || (c.front.length <= 48 && c.back.length <= 48))
  return shuffle(ok).slice(0, n).map((c) => ({ card_id: c.id, left: c.front, right: c.back }))
}

/** Names on one side, formulas or answers on the other, against the clock. */
export default function MatchPairs({ topic }: { topic?: string }) {
  const { data, error, reload, set } = useLoad(() => loadPairs(topic, 6), [topic])
  const exit = () => back(() => go('cards'))
  if (!data || data.length < 3) return <><Header title="Match pairs" mid={data && <span />} onBack={exit} /><main class="page k-flush">{data ? <Blank>At least 3 short cards are needed to play.</Blank> : error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={6} />}</main></>
  return <Game pairs={data} topic={topic} again={() => { set(undefined); reload() }} exit={exit} />
}

function Game({ pairs, topic, again, exit }: { pairs: Pair[]; topic?: string; again: () => void; exit: () => void }) {
  const [tiles] = useState<Tile[]>(() => shuffle(pairs.flatMap((p) => [
    { key: p.card_id + 'l', card_id: p.card_id, text: p.left, side: 'l' as const },
    { key: p.card_id + 'r', card_id: p.card_id, text: p.right, side: 'r' as const }])))
  const [sel, setSel] = useState<Tile | null>(null), [done, setDone] = useState<Set<string>>(new Set()), [bad, setBad] = useState<string[]>([])
  const [wrong, setWrong] = useState(0), [secs, setSecs] = useState(0)
  const prefs = usePrefs(), start = useRef(Date.now()), over = done.size === pairs.length
  useEffect(() => { if (over) return; const i = setInterval(() => setSecs(Math.floor((Date.now() - start.current) / 1000)), 500); return () => clearInterval(i) }, [over])
  const points = (d: number) => Math.max(0, pairs.length * 100 - d * 2 - wrong * 25)
  const tap = (t: Tile) => {
    if (done.has(t.card_id) || over) return
    if (!sel) return setSel(t)
    if (sel.key === t.key) return setSel(null)
    if (sel.card_id === t.card_id) {
      if (prefs.haptics) navigator.vibrate?.(12)
      const nd = new Set(done).add(t.card_id); setDone(nd); setSel(null)
      reviewCard(t.card_id, 4, Date.now() - start.current, 'match').catch(() => {})
      if (nd.size === pairs.length) {
        const d = Math.floor((Date.now() - start.current) / 1000); setSecs(d)
        postScore({ game: 'pairs', topic_id: topic, score: points(d), duration_s: d, detail: JSON.stringify({ pairs: pairs.length, wrong }) }).catch(() => toast('Score not saved'))
      }
    } else {
      if (prefs.haptics) navigator.vibrate?.([12, 40, 12])
      reviewCard(sel.card_id, 1, undefined, 'match').catch(() => {})
      setWrong(wrong + 1); setBad([sel.key, t.key]); setSel(null); setTimeout(() => setBad([]), 450)
    }
  }
  if (over) return (
    <><Header mid={<span />} onBack={exit} /><main class="page k-flush"><div class="k-pad"><h1 class="k-title">{pairs.length} pairs in {mmss(secs)}</h1></div>
      <div class="gm-rows"><Row flat name="Points" count={points(secs)} /><Row flat name="Wrong pairs" count={wrong} /></div>
      <div class="k-pad"><div class="ex-do"><button class="btn primary block" onClick={again}>Play again</button><button class="btn block" onClick={exit}>Done</button></div></div></main></>
  )
  return (
    <>
      <Header title="Match pairs" mid={<span class="ex-time"><b>{mmss(secs)}</b></span>} onBack={exit} right={<span class="k-meta gm-n">{done.size} of {pairs.length}</span>} />
      <main class="page gm">
        <p class="k-meta">Tap a name, then what belongs to it.</p>
        <div class="gm-tiles">{tiles.map((t) => (
          <button class={cx('gm-tile', t.side === 'l' && 'name', done.has(t.card_id) && 'done', sel?.key === t.key && 'sel', bad.includes(t.key) && 'bad')} disabled={done.has(t.card_id)} aria-pressed={sel?.key === t.key} aria-label={t.text.includes('$') ? plainText(t.text) : undefined} onClick={() => tap(t)}><Md text={t.text} /></button>
        ))}</div>
        <span class="sr" aria-live="polite">{bad.length ? 'Not a pair' : done.size ? `${done.size} of ${pairs.length} pairs found` : ''}</span>
      </main>
    </>
  )
}
