import { useEffect, useRef, useState } from 'preact/hooks'
import { getCards, postScore, reviewCard } from '../api'
import { Blank, LoadError, Move, Row, Skeleton } from '../kit'
import { Md } from '../md'
import { go, back } from '../router'
import { usePrefs } from '../store'
import type { Card } from '../types'
import { Header, toast, useLoad } from '../ui'
import { shuffle } from '../util'

const LIMIT = 60

/** One card after the other for a minute. */
export default function TimedRecall({ topic }: { topic?: string }) {
  const [round, setRound] = useState(0)
  const { data, error, reload } = useLoad(() => getCards(topic).then((c) => shuffle(c)), [topic, round])
  const exit = () => back(() => go('cards'))
  if (!data?.length) return <><Header title="Timed recall" mid={data && <span />} onBack={exit} /><main class="page k-flush">{data ? <Blank>No cards to play with yet.</Blank> : error ? <LoadError error={error} retry={reload} /> : <Skeleton kind="text" rows={3} />}</main></>
  return <Play key={round} cards={data} topic={topic} again={() => setRound(round + 1)} exit={exit} />
}

function Play({ cards, topic, again, exit }: { cards: Card[]; topic?: string; again: () => void; exit: () => void }) {
  const [started, setStarted] = useState(false), [left, setLeft] = useState(LIMIT)
  const [i, setI] = useState(0), [reveal, setReveal] = useState(false), [typed, setTyped] = useState('')
  const [got, setGot] = useState(0), [notYet, setNotYet] = useState(0), [run, setRun] = useState(0), [best, setBest] = useState(0)
  const t0 = useRef(Date.now()), start = useRef(0), posted = useRef(false), over = started && left <= 0, prefs = usePrefs()
  useEffect(() => {
    if (!started || over) return
    const iv = setInterval(() => setLeft(Math.max(0, LIMIT - Math.floor((Date.now() - start.current) / 1000))), 250)
    return () => clearInterval(iv)
  }, [started, over])
  useEffect(() => {
    if (over && !posted.current) { posted.current = true; postScore({ game: 'recall', topic_id: topic, score: got, duration_s: LIMIT, detail: JSON.stringify({ missed: notYet, best }) }).catch(() => toast('Score not saved')) }
  }, [over])
  const c = cards[i % cards.length]
  const grade = (ok: boolean) => {
    if (prefs.haptics) navigator.vibrate?.(ok ? 12 : [12, 40, 12])
    const secs = (Date.now() - t0.current) / 1000
    reviewCard(c.id, ok ? (secs < 5 ? 5 : secs < 12 ? 4 : 3) : 1, Math.round(secs * 1000), 'recall').catch(() => {})
    if (ok) { setGot(got + 1); setRun(run + 1); setBest(Math.max(best, run + 1)) } else { setNotYet(notYet + 1); setRun(0) }
    setI(i + 1); setReveal(false); setTyped(''); t0.current = Date.now()
  }
  if (!started) return (
    <><Header mid={<span />} onBack={exit} /><main class="page k-flush"><div class="k-pad dr-start"><h1 class="k-title">Timed recall</h1>
      <p>Read the card, say the answer, look, then say if you knew it. Cards you answer fast come back later.</p>
      <Move title="Start" line="60 seconds" onClick={() => { start.current = t0.current = Date.now(); setStarted(true) }} /></div></main></>
  )
  if (over) return (
    <><Header mid={<span />} onBack={exit} /><main class="page k-flush"><div class="k-pad"><h1 class="k-title">{got} card{got === 1 ? '' : 's'} recalled</h1></div>
      <div class="gm-rows"><Row flat name="Not yet" count={notYet} /><Row flat name="Most in a row" count={best} /></div>
      <div class="k-pad"><div class="ex-do"><button class="btn primary block" onClick={again}>Play again</button><button class="btn block" onClick={exit}>Done</button></div></div></main></>
  )
  return (
    <>
      <Header title="Timed recall" onBack={exit} mid={<span class={left <= 10 ? 'ex-time low' : 'ex-time'} role="timer" aria-label={`${left} seconds left`}><b>{left} s</b> left</span>} right={<span class="k-meta gm-n">{got} known</span>} />
      <main class="page rv">
        <div class="rv-q k-read"><Md text={c.front} /></div>
        {reveal ? <div class="rv-a k-read"><Md text={c.back} />{typed.trim() && <p class="k-meta">You typed: {typed}</p>}</div>
          : <input class="gm-in" type="text" aria-label="Your answer, if you want to type it" placeholder="Type it, if you like" value={typed} autocomplete="off" onInput={(e) => setTyped(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && setReveal(true)} />}
      </main>
      <div class="actionbar">
        {!reveal ? <button class="btn primary grow" onClick={() => setReveal(true)}>Show answer</button>
          : <><button class="btn grow" onClick={() => grade(false)}>Not yet</button><button class="btn grow" onClick={() => grade(true)}>I knew it</button></>}
      </div>
    </>
  )
}
