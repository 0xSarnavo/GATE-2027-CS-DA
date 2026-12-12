/** A running test on this device: the answers stay here until the server has them, so a reload, a dead battery or no connection never costs one. */
import type { Q } from '../../types'

export interface Ans { sel: string[]; nat: string; marked: boolean; visited: boolean; /** Seconds spent on the question. */ t: number }
export interface Saved {
  a: Record<string, Ans>; cur: number
  /** What Test home says about it. Left out by tests that were started before the redesign. */
  kind?: string; n?: number; allowed?: number
  /** Device time of the start, in ms: the clock of the test may not depend on how well this device agrees with the server. */
  started?: number
}
export const blank = (): Ans => ({ sel: [], nat: '', marked: false, visited: false, t: 0 })

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>
const PRE = 'gate.test.'
const mem = new Map<string, string>() // private mode or a full disk: at least until the app is closed
const disk = (): Store | undefined => { try { return localStorage } catch { return undefined } }

export function read(id: string, s = disk()): Saved | null {
  try { const v = JSON.parse(mem.get(id) ?? s?.getItem(PRE + id) ?? 'null'); return v && typeof v === 'object' ? { ...v, a: v.a ?? {}, cur: v.cur ?? 0 } : null } catch { return null }
}
export function save(id: string, v: Saved, s = disk()) {
  const text = JSON.stringify(v)
  try { if (!s) throw 0; s.setItem(PRE + id, text); mem.delete(id) } catch { mem.set(id, text) }
}
export function forget(id: string, s = disk()) { mem.delete(id); try { s?.removeItem(PRE + id) } catch { /* nothing was stored */ } }
const ids = (s = disk()) => { const out = new Set(mem.keys()); try { for (let i = 0; i < (s?.length ?? 0); i++) { const k = s!.key(i); if (k?.startsWith(PRE)) out.add(k.slice(PRE.length)) } } catch { /* as above */ } return [...out] }

type AQ = Pick<Q, 'id' | 'type'>
/** The answer as the server takes it: "" when there is none, letters in order. */
export const given = (q: AQ, a?: Ans) => (!a ? '' : q.type === 'NAT' ? a.nat.trim() : [...a.sel].sort().join(','))
const has = (a: Ans) => !!a.nat.trim() || a.sel.length > 0

/** The five states of the exam's own question list. */
export type State = 'nv' | 'na' | 'a' | 'm' | 'am'
export const stateOf = (q: AQ, a?: Ans): State => (!a?.visited ? 'nv' : a.marked ? (given(q, a) ? 'am' : 'm') : given(q, a) ? 'a' : 'na')
export const countStates = (qs: AQ[], a: Record<string, Ans>) => { const c: Record<State, number> = { nv: 0, na: 0, a: 0, m: 0, am: 0 }; for (const q of qs) c[stateOf(q, a[q.id])]++; return c }

/** Seconds left, never below 0. */
export const left = (started: number, allowed: number, now: number) => Math.max(0, allowed - Math.floor((now - started) / 1000))

export interface Open { id: string; kind: string; n: number; done: number; /** 0: time is up, the answers still have to be sent. */ left: number }
interface Row { id: string; kind: string; started_at?: string; submitted_at?: string | null; allowed_s: number }
/** Tests started here and not handed in, newest first. `tests` is the server's list, when there is one: it knows which were handed in. */
export function openTests(tests: Row[], now: number, s = disk()): Open[] {
  const out: (Open & { at: number })[] = []
  for (const id of ids(s)) {
    const v = read(id, s), row = tests.find((t) => t.id === id)
    if (!v || row?.submitted_at) { if (row?.submitted_at) forget(id, s); continue }
    const at = v.started ?? Date.parse(row?.started_at ?? ''), allowed = v.allowed ?? row?.allowed_s
    if (!allowed || !(at > 0)) continue
    const done = Object.values(v.a).filter(has).length, rest = left(at, allowed, now)
    if (!rest && !done) { forget(id, s); continue } // nothing was answered: nothing to keep
    out.push({ id, kind: v.kind ?? row?.kind ?? 'quick', n: v.n ?? 0, done, left: rest, at })
  }
  return out.sort((a, b) => b.at - a.at).map(({ at: _, ...o }) => o)
}

/** What can be typed as a number: digits, one point, a sign in front, an exponent. */
export const number = (s: string) => s.replace(/[^0-9.\-+eE]/g, '')
export const isNumber = (s: string) => !s.trim() || Number.isFinite(Number(s))
