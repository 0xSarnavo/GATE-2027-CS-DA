import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { loadKatex, Md } from '../md'
import { Icon } from '../ui'
import { byId, easeOut, mixFrame, stateAt, targetFrame, type Frame, type St } from './engine'
import { Objects } from './render'
import type { Scene } from './types'
import { validateScene } from './validate'
import './anim.css'

const DUR = 520
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function SceneErrors({ errors }: { errors: string[] }) {
  return <div class="anim-err" role="alert"><b>Scene is invalid</b><ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div>
}

/** A figure that moves one step per tap and never by itself. `step` and `onStep` tie it to the worked example. */
export function AnimPlayer({ scene, step, onStep }: { scene: Scene; step?: number; onStep?: (i: number) => void }) {
  const check = useMemo(() => validateScene(scene), [scene])
  if (!check.ok) return <SceneErrors errors={check.errors} />
  return <Player scene={scene} step={step} onStep={onStep} />
}

function Player({ scene, step: ext, onStep }: { scene: Scene; step?: number; onStep?: (i: number) => void }) {
  const n = scene.steps.length
  const [i, setI] = useState(Math.min(Math.max(ext ?? 0, 0), n - 1))
  const [katex, setKatex] = useState<any>(null)
  const [w, setW] = useState(330)
  const vb = scene.viewBox ?? [0, 0, 360, 240]
  const objs = useMemo(() => byId(scene), [scene])
  const [view, setView] = useState(() => { const st = stateAt(scene, i); return { st, fr: targetFrame(scene, st), e: 1 } })
  const frameRef = useRef<Frame | null>(null)
  const previousStep = useRef(i)
  const raf = useRef(0)
  const stage = useRef<HTMLDivElement>(null)
  const needsMath = scene.objects.some((o) => o.kind === 'math')

  useEffect(() => { if (needsMath) loadKatex().then(setKatex) }, [needsMath])
  useEffect(() => {
    const el = stage.current; if (!el || typeof ResizeObserver === 'undefined') return
    // a drawing that is held back in height is drawn smaller than its box is wide
    const ro = new ResizeObserver(() => setW(Math.min(el.clientWidth, el.clientHeight * vb[2] / vb[3]) || 330)); ro.observe(el); return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const st: St = stateAt(scene, i), to = targetFrame(scene, st), from = frameRef.current
    const fromStep = previousStep.current
    previousStep.current = i
    const crossed = Math.abs(i - fromStep) === 1 ? scene.steps[Math.max(i, fromStep)] : undefined
    const moves = crossed?.move ? Array.isArray(crossed.move) ? crossed.move : [crossed.move] : []
    const arcs = Object.fromEntries(moves.filter((m) => m.arc).map((m) => [m.id, m.arc!]))
    cancelAnimationFrame(raf.current)
    if (!from || reduced()) { frameRef.current = to; setView({ st, fr: to, e: 1 }); return }
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / DUR), e = easeOut(p)
      const fr = p >= 1 ? to : mixFrame(from, to, st.drawing, e, arcs)
      frameRef.current = fr; setView({ st, fr, e }); if (p < 1) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [i, scene])

  useEffect(() => { if (ext !== undefined && ext !== i) setI(Math.min(n - 1, Math.max(0, ext))) }, [ext])
  useEffect(() => { onStep?.(i) }, [i])
  const go = (k: number) => setI(Math.min(n - 1, Math.max(0, k)))

  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const m: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n - 1 }
    if (e.key in m) { e.preventDefault(); go(m[e.key]) }
  }
  const sw = useRef<{ x: number; y: number } | null>(null)
  const scale = w / vb[2]
  const fs = useCallback((s: number) => Math.max(s, 12 / scale), [scale])
  const atEnd = i >= n - 1

  return <figure class="anim k-fig" role="group" aria-roledescription="step-by-step figure" aria-label={scene.title} tabIndex={0} onKeyDown={key}>
    <div class="anim-stage" ref={stage}
      onPointerDown={(e) => { sw.current = { x: e.clientX, y: e.clientY } }}
      onPointerUp={(e) => {
        const s = sw.current; sw.current = null; if (!s) return
        const dx = e.clientX - s.x, dy = e.clientY - s.y
        if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(i + (dx < 0 ? 1 : -1))
      }}
      onPointerCancel={() => { sw.current = null }}>
      <svg viewBox={vb.join(' ')} role="img" aria-label={scene.title} class="anim-svg">
        <Objects c={{ scene, objs, st: view.st, fr: view.fr, e: view.e, fs, katex }} />
      </svg>
    </div>
    <div class="anim-ctl">
      <b aria-hidden="true">Step {i + 1} of {n}.</b>
      {i > 0 && <button type="button" class="icon-btn" aria-label="Step back" onClick={() => go(i - 1)}><Icon.back /></button>}
      <button type="button" class="btn sm" onClick={() => go(atEnd ? 0 : i + 1)}>{atEnd ? 'Start again' : 'Next step'}</button>
    </div>
    {/* every caption keeps its room, so the text under the figure does not jump */}
    <figcaption class="anim-cap" aria-live="polite">
      {scene.steps.map((s, k) => <div key={k} class={k === i ? '' : 'aoff'} aria-hidden={k === i ? undefined : true}>
        <span class="sr">Step {k + 1} of {n}. </span><Md text={s.caption} />
        {s.math && <Md text={s.math.includes('$') ? s.math : `$$${s.math}$$`} class="cap-math" />}
      </div>)}
    </figcaption>
  </figure>
}
