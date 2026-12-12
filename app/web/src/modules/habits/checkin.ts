/** The check-in form, on Today and in Log. Pure, unit tested. */
export interface Form { gym_done: boolean; revision_done: boolean; sleep_hours: number | null; mood: number | null; energy: number | null; notes: string; /** The user's own minutes per subject; a subject without any is counted by the app. */ study_minutes: Record<string, number> }

/** What is stored for the day. Something that was never entered is empty here, not a middle value. */
export const toForm = (c: any): Form => ({ gym_done: !!c?.gym_done, revision_done: !!c?.revision_done, sleep_hours: c?.sleep_hours ?? null, mood: c?.mood ?? null, energy: c?.energy ?? null, notes: c?.notes ?? '', study_minutes: { ...c?.manual_minutes } })

/** Only what differs from the stored check-in, or null: the server writes every field it gets, so a save must not send back what nobody touched. */
export function changes(was: Form, now: Form): Record<string, unknown> | null {
  const { study_minutes: a, ...old } = was, { study_minutes: b, ...form } = now
  const out: Record<string, unknown> = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== (old as any)[k]))
  // a subject taken out again goes as 0, or the server would keep its minutes
  const minutes = Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].filter((id) => a[id] !== b[id]).map((id) => [id, b[id] ?? 0]))
  if (Object.keys(minutes).length) out.study_minutes = minutes
  return Object.keys(out).length ? out : null
}
