/**
 * Shared pieces of the redesign. Styles: styles/20-kit.css. Spec: 01-UI-SPEC.md sections 4 to 6.
 * Rows and headings carry their own 16px side padding: put them in <main class="page k-flush"> and wrap loose
 * blocks (a Move, a paragraph) in .k-pad. Classes without a component: k-txt (text button), k-links (a line of them), k-meta, k-read, k-title,
 * k-n (numeral), k-display. Type sizes: 12 (tab labels), 14, 16, 18, 22, 56. Paddings: 4px grid.
 */
import type { ComponentChildren, JSX } from 'preact'
import { useMemo } from 'preact/hooks'
import { getTopics, getWeightage } from './api'
import { activePaper, nextChapter, paperSheet, type SubjectRow } from './marks'
import { go } from './router'
import { usePrefs } from './store'
import { Icon, useLoad } from './ui'
import { cx, today } from './util'

// ---------- pressable ----------
type TapProps = Omit<JSX.HTMLAttributes<HTMLElement>, 'onClick'> & { to?: string; onClick?: () => void; disabled?: boolean }
/** One tap target: a link when `to` is a route ("syllabus/ga"), a button when there is only `onClick`, plain text otherwise. */
export function Tap({ to, onClick, disabled, ...rest }: TapProps) {
  const p = rest as any
  if (to !== undefined && !disabled) return <a {...p} href={'#/' + to}
    onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); onClick?.(); go(to) }}
    onKeyDown={(e) => { if (e.key === ' ') { e.preventDefault(); e.currentTarget.click() } }} />
  if (onClick || disabled) return <button type="button" {...p} disabled={disabled} onClick={onClick} />
  return <div {...p} />
}
const Chev = () => <span class="k-chev"><Icon.chev size={16} /></span>

// ---------- cells: one cell is one mark ----------
export type Cell = '' | 'stale' | 'on' | 'half' | 'next'
export interface CellsProps {
  /** Count form, drawn in this order: stale, covered, half, the marker, empty. `on` includes the stale ones. */
  n?: number; on?: number; half?: number; stale?: number; next?: boolean
  /** Or one state per cell, for a list that is not filled from the left (concepts read). */
  cells?: Cell[]
  size?: 'sm' | 'lg'
  /** Play the fill animation once on the last covered cell. */
  fill?: boolean
  /** Read out as an image. Leave it off when the row around it already says this. */
  label?: string
}
export function Cells({ n = 0, on = 0, half = 0, stale = 0, next, cells, size, fill, label }: CellsProps) {
  // a row with no empty cell left shows the marker in its last, half filled cell
  const at = next && on < n ? Math.min(on + half, n - 1) : -1
  const list = cells ?? Array.from({ length: n }, (_, i): Cell => (i === at ? 'next' : i < stale ? 'stale' : i < on ? 'on' : i < on + half ? 'half' : ''))
  return (
    <span class={cx('k-cells', size && 'k-' + size)} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
      {list.map((c, i) => <i class={cx(c, fill && i === on - 1 && 'k-fill')} />)}
    </span>
  )
}

/** Where you are in a session (questions, cards): done segments solid, the current one orange. `i` starts at 1. */
export const Segs = ({ i, n, label = `Question ${i} of ${n}` }: { i: number; n: number; label?: string }) => (
  <span class="k-segs" role="img" aria-label={label}>{Array.from({ length: n }, (_, k) => <i class={k < i - 1 ? 'on' : k === i - 1 ? 'next' : ''} />)}</span>
)

/** One subject on the sheet. With `to` the whole row is a link; without it a still row (Progress). */
export function MarksRow({ row, next, to, sel, size }: { row: SubjectRow; next?: boolean; to?: string; sel?: boolean; size?: 'sm' }) {
  const label = [`${row.cells} mark${row.cells === 1 ? '' : 's'}`, row.filled && `${row.filled} covered`, row.half && '1 started', row.stale && `${row.stale} worth checking again`, next && 'next'].filter(Boolean).join(', ')
  return (
    <Tap to={to} class={cx('k-mrow', sel && 'sel')} aria-current={sel ? 'page' : undefined}>
      <span class="k-n" aria-hidden="true">{row.cells}</span>
      <span class="k-b">
        <span class="k-mt"><b>{row.name}</b>{to !== undefined && <Chev />}</span>
        <Cells n={row.cells} on={row.filled} half={row.half} stale={row.stale} next={next} size={size} label={label} />
      </span>
    </Tap>
  )
}

// ---------- the move: the one primary action that starts or continues work ----------
/** title says what, line says how long or why. At most one Move or .btn.primary in view. */
export function Move({ title, line, to, onClick, disabled }: { title: ComponentChildren; line?: ComponentChildren; to?: string; onClick?: () => void; disabled?: boolean }) {
  return (
    <Tap class="k-move" to={to} onClick={onClick} disabled={disabled}>
      <span><b>{title}</b>{line && <small>{line}</small>}</span>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </Tap>
  )
}

// ---------- list row ----------
export interface RowProps {
  name: ComponentChildren
  /** Muted line under the name. */
  meta?: ComponentChildren
  /** The gutter holds one of these: a numeral (marks, a count), a time ("14:00"), or any node (a Box). */
  n?: number | string; time?: string; gut?: ComponentChildren
  /** No gutter at all. */
  flat?: boolean
  /** Right side: a muted fact, then a count. */
  fact?: ComponentChildren; count?: number | string
  to?: string; onClick?: () => void
  /** One 44px control in place of the chevron. It sits beside the tap target, not inside it. */
  control?: ComponentChildren
  /** The row of the page that is open (desktop panes). */
  sel?: boolean
  /** Not available yet. Still focusable, so it can say why. */
  locked?: boolean
}
export function Row({ name, meta, n, time, gut, flat, fact, count, to, onClick, control, sel, locked }: RowProps) {
  const press = to !== undefined || !!onClick
  const row = (
    <Tap to={locked ? undefined : to} onClick={onClick ?? (locked ? () => {} : undefined)} class={cx('k-row', flat && 'flat', sel && 'sel')} aria-current={sel ? 'page' : undefined} aria-disabled={locked || undefined}>
      {!flat && <span class="k-g">{n !== undefined ? <span class="k-n">{n}</span> : time ?? gut}</span>}
      <span class="k-b"><b>{name}</b>{meta && <span class="k-meta">{meta}</span>}</span>
      <span class="k-r">{fact && <span>{fact}</span>}{count !== undefined && <b>{count}</b>}{press && !control && <Chev />}</span>
    </Tap>
  )
  return control ? <div class="k-ctl">{row}{control}</div> : row
}

/** State box for concepts and question sets: a number, solid with a tick when done, orange when it is next, a lock. */
export function Box({ n, state, label }: { n?: number | string; state?: 'on' | 'next' | 'lock'; label?: string }) {
  const say = label ?? (state === 'on' ? 'Done' : state === 'next' ? 'Next' : state === 'lock' ? 'Locked' : '')
  return (
    <span class={cx('k-box', state)}>
      {state === 'on' ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        : state === 'lock' ? <Icon.lock size={14} /> : n}
      {say && <span class="sr">{say}</span>}
    </span>
  )
}

/** Section heading with an optional muted fact on the right. */
export const Sec = ({ title, fact }: { title: ComponentChildren; fact?: ComponentChildren }) => (
  <div class="k-sec"><h2>{title}</h2>{fact && <span class="k-meta">{fact}</span>}</div>
)

// ---------- states ----------
/** Loading, in the shape of what will appear: list or marks rows, or a title with text bars. */
export function Skeleton({ rows = 6, kind = 'rows' }: { rows?: number; kind?: 'rows' | 'text' }) {
  return (
    <div class={cx('k-skel', kind)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, () => kind === 'rows' ? <div><i /><span><i /><i /></span></div> : <i />)}
    </div>
  )
}
/** Nothing here: one sentence of fact, then at most one action. */
export const Blank = ({ children, action }: { children: ComponentChildren; action?: ComponentChildren }) => <div class="k-blank"><p>{children}</p>{action}</div>
/** `error` is the message from useLoad. */
export const LoadError = ({ error, retry }: { error: string; retry: () => void }) => (
  <div class="k-blank" role="alert">
    <p><b>Couldn't load this.</b> {/fetch|network|offline/i.test(error) ? 'You may be offline. Check your connection and try again.' : error}</p>
    <button type="button" class="btn" onClick={retry}>Try again</button>
  </div>
)

// ---------- data ----------
/** Topics, weightage, the sheet of the paper in use and the Continue target. Both calls are cached by api.ts. */
export function useMarks() {
  const paper = activePaper(usePrefs()), day = today()
  const q = useLoad(() => Promise.all([getTopics(), getWeightage()]), [])
  const [topics, weightage] = q.data ?? []
  const m = useMemo(() => topics && weightage
    ? { sheet: paperSheet(paper, topics, weightage, day), next: nextChapter(paper, topics, weightage) }
    : { sheet: null, next: undefined }, [topics, weightage, paper, day])
  return { paper, topics, weightage, ...m, loading: q.loading, error: q.error, reload: q.reload }
}
