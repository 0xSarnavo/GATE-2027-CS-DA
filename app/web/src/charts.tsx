/**
 * Charts in plain HTML, so their words keep their size at every width. Ink is what you did, the light part is what it is measured
 * against (planned, answered), and the words sit on the thing they name. `say` is the whole chart as a sentence, for screen readers.
 */
import type { ComponentChildren } from 'preact'
import { Tap } from './kit'
import { Icon } from './ui'
import { cx } from './util'

const Figure = ({ say, class: c, children }: { say: string; class: string; children: ComponentChildren }) => (
  <div class={c} role="img" aria-label={say}>{children}</div>
)

export interface Col { label: string; front: number; back?: number; /** Shown under the column in ink. Nothing for a day or week without any. */ value?: string }
/** One column per week or day. Over 10 columns only every seventh has its words. `top` cuts off columns that would flatten the rest. */
export function Columns({ data, say, top = Infinity }: { data: Col[]; say: string; top?: number }) {
  const max = Math.min(top, Math.max(1, ...data.flatMap((d) => [d.front, d.back ?? 0]))), many = data.length > 10
  const h = (v: number) => (v > 0 ? `max(3px, ${Math.min(100, (v / max) * 100)}%)` : '0')
  return (
    <Figure say={say} class={cx('cht-cols', many && 'many')}>
      {data.map((d, i) => (
        <div>
          <span class="cht-bar">{!!d.back && <i style={{ height: h(d.back) }} />}<b style={{ height: h(d.front) }} /></span>
          {!many && <b>{d.value}</b>}
          <span class="k-meta">{!many || (i > 3 && (data.length - 1 - i) % 7 === 0) ? d.label : ''}</span>
        </div>
      ))}
    </Figure>
  )
}

const H = 144
/** Scores over time, oldest first. `refs` are level lines with their name at the left ("Target 60"). Needs two points to be a line. */
export function Trend({ points, refs = [], say }: { points: { label: string; score: number }[]; refs?: { label: string; y: number }[]; say: string }) {
  const n = points.length
  if (n < 2) return null
  const max = Math.min(100, Math.ceil(Math.max(10, ...points.map((p) => p.score * 1.2), ...refs.map((r) => r.y * 1.05)) / 10) * 10)
  const x = (i: number) => (i / (n - 1)) * 100, y = (v: number) => H * (1 - Math.min(max, Math.max(0, v)) / max)
  const best = points.reduce((a, p, i) => (p.score > points[a].score ? i : a), 0), few = n <= 5
  // two names on almost the same height would sit on each other
  let last = -99
  const names = [...refs].sort((a, b) => b.y - a.y).map((r) => ({ ...r, at: (last = Math.max(y(r.y), last + 20)) }))
  return (
    <Figure say={say} class={cx('cht-trend', refs.length > 0 && 'refs')}>
      {names.map((r) => <span class="cht-ref k-meta" style={{ top: r.at + 'px' }}>{r.label}</span>)}
      <div class="cht-plot" style={{ height: H + 'px' }}>
        {refs.map((r) => <i class="cht-level" style={{ top: y(r.y) + 'px' }} />)}
        <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true"><polyline points={points.map((p, i) => `${x(i)},${y(p.score)}`).join(' ')} /></svg>
        {points.map((p, i) => <span class="cht-pt" style={{ left: x(i) + '%', top: y(p.score) + 'px' }}>{(few || i === 0 || i === n - 1 || i === best) && <b>{Math.round(p.score * 10) / 10}</b>}</span>)}
      </div>
      <div class="cht-x k-meta"><span>{points[0].label}</span><span>{points[n - 1].label}</span></div>
    </Figure>
  )
}

export interface BarRow { name: ComponentChildren; value: string; /** 0 to 1 */ part: number; to?: string }
/** Named bars, all measured on the same length. The words beside a bar already say it, so the bar itself is not read out. */
export const Bars = ({ rows }: { rows: BarRow[] }) => (
  <div>{rows.map((r) => (
    <Tap class="k-row cht-row" to={r.to}>
      <b>{r.name}</b><span class="k-meta">{r.value}</span>{r.to !== undefined && <span class="k-chev"><Icon.chev size={16} /></span>}
      <span class="cht-track" aria-hidden="true"><i style={{ width: Math.max(0, Math.min(1, r.part)) * 100 + '%' }} /></span>
    </Tap>
  ))}</div>
)
