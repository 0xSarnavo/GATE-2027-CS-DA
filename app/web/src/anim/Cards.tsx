import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { Md } from '../md'
import { usePrefs } from '../store'
import { Icon } from '../ui'
import { AnimPlayer } from './Player'
import type { Card, Check, Example, ExplainerFile, Scene } from './types'
import './anim.css'

export type Mode = 'focus' | 'full'
export type TryRef = { id?: string; label: string }

/** One normalised view of a card: v2 fields win, v1 fields (what/why/how/trap) fill the gaps. */
export function normCard(c: Card) {
  const v2 = !!c.idea
  const asEx = (e: Example | string): Example => (typeof e === 'string' ? { setup: e, steps: [] } : e)
  const examples = (c.examples?.length ? c.examples : c.example ? [c.example] : []).map(asEx)
  const checks: Check[] = Array.isArray(c.check) ? c.check : c.check ? [c.check] : []
  return {
    idea: c.idea ?? c.what, ideaFull: v2 ? c.idea_full : c.what_full, simple: c.simple?.trim() || undefined,
    definition: c.definition, intuition: c.intuition_full, examples, checks,
    why: c.why, whyFull: c.why_full, how: c.how, howFull: c.how_full, mistake: c.mistake ?? c.trap, mistakeFull: c.mistake ? undefined : c.trap_full,
    edge: c.edge_cases ?? [], links: c.connections ?? [], asked: c.asked,
    tryRef: (typeof c.try === 'string' ? { label: c.try } : c.try) as TryRef | undefined,
  }
}

const Part = ({ title, children }: { title: string; children: ComponentChildren }) => <section class="cr-part"><h2>{title}</h2>{children}</section>
const Points = ({ items }: { items: string[] }) => <ul class="cr-points">{items.map((t) => <li><Md text={t} /></li>)}</ul>

/** The question is there to be answered first; the answer opens on a tap. */
export function CheckList({ items, uid, start = 0 }: { items: Check[]; uid: string; start?: number }) {
  const [open, setOpen] = useState<Record<number, boolean>>({})
  return <>{items.map((c, i) => {
    const id = `${uid}-chk-${start + i}`, on = !!open[i]
    return <div class="cr-check">
      <Md text={c.q} />
      {on && <div class="cr-answer" id={id}><Md text={c.a} /></div>}
      <button type="button" class="btn sm" aria-expanded={on} aria-controls={id} onClick={() => setOpen({ ...open, [i]: !on })}>{on ? 'Hide answer' : 'Show answer'}</button>
    </div>
  })}</>
}

/** Worked example: what is given, numbered steps, the answer. With as many steps as the figure, the two move together. */
function ExampleView({ ex, scene, step, setStep }: { ex: Example; scene?: Scene; step?: number; setStep?: (n: number) => void }) {
  const steps = ex.steps ?? []
  const sync = !!scene && !!setStep && steps.length > 0 && scene.steps.length === steps.length
  return <>
    {ex.setup && <Md text={ex.setup} />}
    {steps.length > 0 && <ol class="k-steps">{steps.map((s, i) => {
      const at = !sync ? '' : i === step ? ' cur' : i > step! ? ' later' : ''
      const body = <><span class="k-num" aria-hidden="true">{i + 1}</span><Md text={s} /></>
      return <li aria-current={at === ' cur' ? 'step' : undefined}>
        {sync ? <button type="button" class={'k-step' + at} title="Show this step in the figure" onClick={() => setStep!(i)}>{body}</button> : <div class="k-step">{body}</div>}
      </li>
    })}</ol>}
    {ex.answer && <div class="cr-answer"><Md text={`**Answer.** ${ex.answer}`} /></div>}
  </>
}

/**
 * The body of one concept, in the order it is learned: idea, figure, worked example, check. "Go deeper" holds the rest.
 * `step` and `onStep` hand the figure's step to the caller; with `figure={false}` the caller also draws the figure (wide screens).
 */
export function ConceptBody({ card, scenes, uid, deeper = false, onTry, step: ext, onStep, figure = true }: {
  card: Card; scenes: Record<string, Scene>; uid: string; deeper?: boolean; onTry?: (t: TryRef, c: Card) => void
  step?: number; onStep?: (n: number) => void; figure?: boolean
}) {
  const { simple: simpleOn } = usePrefs()
  const [open, setOpen] = useState(deeper)
  const [peek, setPeek] = useState<boolean | null>(null)
  const [own, setOwn] = useState(0)
  const step = ext ?? own, setStep = onStep ?? setOwn
  const n = normCard(card)
  const scene = card.scene ? scenes[card.scene] : undefined
  const simple = !!n.simple && (peek ?? simpleOn)
  const how = n.howFull?.length ? n.howFull : n.how, why = (n.whyFull ?? n.why)?.replace(/\s*asked:[^\n]*$/i, ''), mistake = n.mistakeFull ?? n.mistake
  const rest = n.examples.slice(1), checks = n.checks.slice(1)
  const inside = [n.definition && 'the exact rule', rest.length > 0 && `${rest.length} more example${rest.length > 1 ? 's' : ''}`, mistake && 'the common mistake', how?.length && 'how to solve it in the exam'].filter(Boolean).join(', ')
  return <article class="cr" aria-label={card.title}>
    {simple && <div class="cr-simple k-read" id={uid + '-simple'}><Md text={n.simple} /></div>}
    {n.idea && <div class="k-read"><Md text={n.idea} /></div>}
    {n.simple && <div class="k-links"><button type="button" class="k-txt" aria-expanded={simple} aria-controls={uid + '-simple'} onClick={() => setPeek(!simple)}>{simple ? 'Hide the simpler version' : 'Say it more simply'}</button></div>}
    {figure && scene && <AnimPlayer scene={scene} step={step} onStep={setStep} />}
    {n.examples[0] && <Part title="Worked example"><ExampleView ex={n.examples[0]} scene={scene} step={step} setStep={setStep} /></Part>}
    {n.checks[0] && <Part title="Check yourself"><CheckList items={[n.checks[0]]} uid={uid} /></Part>}
    {inside && <div class="cr-deep">
      <button type="button" class="k-row flat" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="k-b"><b>Go deeper</b><span class="k-meta">{inside[0].toUpperCase() + inside.slice(1)}</span></span><span class="k-r"><span class="k-chev"><Icon.chev size={16} /></span></span>
      </button>
      {open && <>
        {n.ideaFull && n.ideaFull !== n.idea && <Part title="The idea in full"><Md text={n.ideaFull} /></Part>}
        {n.definition && <Part title="The exact rule"><Md text={n.definition} /></Part>}
        {n.intuition && <Part title="Why it works"><Md text={n.intuition} /></Part>}
        {rest.map((e) => <Part title={e.level === 'gate' ? 'Another example, as GATE asks it' : e.level === 'twist' ? 'Another example, with a twist' : 'Another example'}><ExampleView ex={e} /></Part>)}
        {why && <Part title="Why it matters"><Md text={why} /></Part>}
        {how && how.length > 0 && <Part title="How to solve it in the exam"><ExampleView ex={{ steps: how }} /></Part>}
        {mistake && <Part title="Common mistake"><Md text={mistake} /></Part>}
        {n.edge.length > 0 && <Part title="Special cases"><Points items={n.edge} /></Part>}
        {n.links.length > 0 && <Part title="Connected ideas"><Points items={n.links} /></Part>}
        {checks.length > 0 && <Part title="More checks"><CheckList items={checks} uid={uid} start={1} /></Part>}
        {n.asked && <div class="cr-asked"><Md text={n.asked.replace(/^asked:?\s*/i, 'Asked in GATE: ')} /></div>}
        {n.tryRef && (onTry ? <button type="button" class="btn cr-try" onClick={() => onTry(n.tryRef!, card)}><Md text={n.tryRef.label} /></button> : <Md text={n.tryRef.label} />)}
      </>}
    </div>}
  </article>
}

/** Every card in a file, stacked (used by the animation gallery). `mode="full"` opens "Go deeper" on each. */
export function ExplainerCards({ file, mode = 'focus', onTry }: { file: ExplainerFile; mode?: Mode; onTry?: (t: TryRef, card: Card) => void }) {
  const scenes: Record<string, Scene> = Object.fromEntries((file.scenes ?? []).map((s) => [s.id, s]))
  return <div class="cr-all">{file.cards.map((c, k) => <div key={(c.atom_id ?? k) + mode}>{c.title && <h2 class="k-title"><Md text={c.title} /></h2>}<ConceptBody card={c} scenes={scenes} uid={`xc${k}`} deeper={mode === 'full'} onTry={onTry} /></div>)}</div>
}
