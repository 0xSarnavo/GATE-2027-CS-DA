import type { ComponentChildren } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import { addPushSubscription, doLogout, exportAll, getBank, getSettings, getVapid, isQueued, patchModule, patchSettings, removePushSubscription } from '../../api'
import { LoadError, Row, Sec, Skeleton } from '../../kit'
import { getTheme, setPrefs, setTheme, usePrefs, type Prefs, type Theme } from '../../store'
import { dur } from '../../tasks'
import { Field, Header, Seg, Sheet, toast, useLoad } from '../../ui'
import { useUnsaved } from '../../update-policy'
import { today } from '../../util'
import { moduleEnabled, refreshModules, useModules } from '../index'
import { MODULE } from '../planner/Onboarding'
import { Opener } from '../planner/TaskList'

type Form = Record<string, string>
const val = (e: Event) => (e.target as HTMLInputElement).value
const GYM = ['gym_start', 'gym_end'], SCHEDULE = ['weekday_study_minutes', 'weekend_study_minutes', 'daily_question_goal', 'exam_date']
const REMIND: [string, string][] = [['reminder_morning', 'Morning plan'], ['reminder_mistakes', 'Mistakes to redo'], ['reminder_checkin', 'Evening check-in'], ['reminder_quiet_start', 'Quiet from'], ['reminder_quiet_end', 'Quiet until']]
/** What the server assumes for a setting that was never saved. */
const DEFAULTS: Form = { gym_start: '', gym_end: '', weekday_study_minutes: '180', weekend_study_minutes: '300', daily_question_goal: '30', exam_date: '', score_target: '',
  reminder_morning: '07:30', reminder_checkin: '21:30', reminder_mistakes: '19:00', reminder_quiet_start: '22:00', reminder_quiet_end: '07:00', reminder_gym_mute: '1' }
const why = (e: any) => toast(/fetch|network|offline|timeout/i.test(e?.message ?? '') ? 'You may be offline. Try again when you are connected.' : e?.message || 'Could not save it. Try again.')

function Switch({ on, set, children, about }: { on: boolean; set: (on: boolean) => void; children: ComponentChildren; about?: ComponentChildren }) {
  return <label class="toggle"><span>{children}{about && <span class="k-meta">{about}</span>}</span><input type="checkbox" checked={on} onChange={() => set(!on)} /><i /></label>
}

/** The groups people change come first and stay open. The rest are rows that say how they are set, and open in place. */
export default function Settings() {
  useModules()
  const { data, error, loading, reload } = useLoad(getSettings, [])
  const [f, setF] = useState<Form>({}), [saved, setSaved] = useState<Form>({}), [last, setLast] = useState(''), [busy, setBusy] = useState('')
  const [open, setOpen] = useState<string>(''), [leaving, setLeaving] = useState(false)
  useEffect(() => { if (data) { const now = Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, String(data[k] ?? v)])); setSaved(now); setF(now) } }, [data])
  useUnsaved(Object.keys(saved).some((k) => f[k] !== saved[k]))
  const head = <Header title="Settings" onBack />
  if (error && !data) return <>{head}<main class="page k-flush"><LoadError error={error} retry={reload} /></main></>
  if (loading || !data || !('exam_date' in saved)) return <>{head}<main class="page k-flush"><Skeleton rows={6} /></main></>

  const gym = !('routine_blocks' in data) // the first plan has one gym slot, later ones have their own fixed hours
  const changed = (keys: string[]) => keys.some((k) => f[k] !== saved[k])
  const groups: Record<string, string[]> = { schedule: [...(gym ? GYM : []), ...SCHEDULE], target: ['score_target'], remind: [...REMIND.map(([k]) => k), 'reminder_gym_mute'] }
  const set = (group: string, k: string, v: string) => { setF((x) => ({ ...x, [k]: v })); setLast(group) }
  const input = (group: string, k: string) => ({ value: f[k], onInput: (e: Event) => set(group, k, val(e)) })
  const save = async (group: string, done: string) => {
    const now = Object.fromEntries(groups[group].map((k) => [k, f[k]]))
    setBusy(group)
    try {
      const r = await patchSettings(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, /_minutes$|_goal$/.test(k) ? +v : v])))
      setSaved((x) => ({ ...x, ...now })); toast(isQueued(r) ? 'Saved offline, will sync' : done)
    } catch (e) { why(e) }
    setBusy('')
  }
  /** Orange only when there is something to save, and only on the group that was touched last. */
  const saveButton = (group: string, label: string, done: string, ok = true) => {
    const on = changed(groups[group])
    return <button type="button" class={on && ok && (last === group || !changed(groups[last] ?? [])) ? 'btn primary' : 'btn'} disabled={!on || !ok || busy === group} onClick={() => save(group, done)}>{label}</button>
  }
  const minutes = (k: string) => (+f[k] > 0 ? dur(+f[k]) : undefined)
  const fold = (id: string, name: string, meta: ComponentChildren, body: () => ComponentChildren) => (
    <div class={open === id ? 'tdy-more open' : 'tdy-more'}><Opener flat name={name} meta={meta} open={open === id} onClick={() => setOpen(open === id ? '' : id)} />{open === id && <div class="k-pad set-in">{body()}</div>}</div>
  )
  return (
    <>
      {head}
      <main class="page k-flush set">
        {moduleEnabled('planner') && <section>
          <Sec title="Schedule" />
          <div class="k-pad set-in">
            <div class="two">
              <Field label="Weekday study" hint={minutes('weekday_study_minutes') ?? 'In minutes'}><input type="number" inputMode="numeric" min="0" step="15" aria-label="Weekday study, in minutes" {...input('schedule', 'weekday_study_minutes')} /></Field>
              <Field label="Weekend study" hint={minutes('weekend_study_minutes') ?? 'In minutes'}><input type="number" inputMode="numeric" min="0" step="15" aria-label="Weekend study, in minutes" {...input('schedule', 'weekend_study_minutes')} /></Field>
              <Field label="Questions a day" hint="0 turns this off"><input type="number" inputMode="numeric" min="0" max="200" {...input('schedule', 'daily_question_goal')} /></Field>
              <Field label="Exam date"><input type="date" {...input('schedule', 'exam_date')} /></Field>
              {gym && <Field label="Gym from"><input type="time" {...input('schedule', 'gym_start')} /></Field>}
              {gym && <Field label="Gym until"><input type="time" {...input('schedule', 'gym_end')} /></Field>}
            </div>
            {saveButton('schedule', 'Save schedule', 'Schedule saved', !!f.exam_date && SCHEDULE.slice(0, 3).every((k) => /^\d+$/.test(f[k])) && +f.daily_question_goal <= 200)}
          </div>
        </section>}
        <Look />
        <Papers />
        <section class="set-more">
          <Sec title="More" />
          {(moduleEnabled('learn') || moduleEnabled('practice')) && <Reading fold={fold} />}
          {moduleEnabled('habits') && fold('remind', 'Reminders', `Morning ${f.reminder_morning}, evening ${f.reminder_checkin}`, () => <>
            <PushButtons />
            <div class="two">{REMIND.map(([k, l]) => <Field label={l}><input type="time" {...input('remind', k)} /></Field>)}</div>
            <Switch on={f.reminder_gym_mute !== '0'} set={(on) => set('remind', 'reminder_gym_mute', on ? '1' : '0')}>Quiet during gym time</Switch>
            {saveButton('remind', 'Save reminder times', 'Reminder times saved')}
          </>)}
          {fold('target', 'Mock score target', saved.score_target ? `${saved.score_target} of 100 marks` : 'Not set', () => <>
            <Field label="Target marks" hint="Drawn as a line over your mock scores"><input type="number" inputMode="numeric" min="0" max="100" {...input('target', 'score_target')} /></Field>
            {saveButton('target', 'Save target', 'Target saved', f.score_target === '' || (+f.score_target >= 0 && +f.score_target <= 100))}
          </>)}
          <Parts fold={fold} />
          <Data fold={fold} />
          {fold('account', 'This app', `Version ${__APP_VERSION__}`, () => <p class="k-meta">To install it: in Safari use Share, then Add to Home Screen. In Chrome use Install app.</p>)}
          {moduleEnabled('learn') && <div class="tdy-more"><Row flat name="Animation gallery" meta="Every figure from the concepts, on one page" to="dev/anim" /></div>}
          <div class="tdy-more"><button type="button" class="k-row flat" aria-haspopup="dialog" onClick={() => setLeaving(true)}><span class="k-b"><b>Sign out</b></span></button></div>
        </section>
      </main>
      {leaving && <Sheet title="Sign out of this device?" onClose={() => setLeaving(false)}>
        <p>Anything not yet synced stays on this device and syncs when you sign in again.</p>
        <button type="button" class="btn block" onClick={doLogout}>Sign out</button>
      </Sheet>}
    </>
  )
}
type Fold = (id: string, name: string, meta: ComponentChildren, body: () => ComponentChildren) => ComponentChildren

// ---------- kept on this device, saved at once ----------
function Look() {
  const prefs = usePrefs(), [theme, set] = useState<Theme>(getTheme())
  return <section>
    <Sec title="Appearance" />
    <div class="k-pad set-in">
      <Seg<Theme> value={theme} onChange={(v) => { setTheme(v); set(v) }} options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} />
      <Switch on={prefs.haptics} set={(haptics) => setPrefs({ haptics })}>Vibrate when you answer</Switch>
    </div>
  </section>
}
function Papers() {
  const { papers } = usePrefs()
  return <section>
    <Sec title="My papers" />
    <div class="k-pad set-in">
      {/* with one paper the sheet follows it; with both, it keeps the one that was open */}
      <Seg<Prefs['papers']> value={papers} onChange={(v) => setPrefs(v === 'both' ? { papers: v } : { papers: v, paperView: v })} options={[['CS', 'CS'], ['DA', 'DA'], ['both', 'Both']]} />
      <p class="k-meta">{papers === 'both' ? 'The Syllabus and Progress get a switch between the two.' : `Marks, progress and what comes next follow the ${papers} paper.`}</p>
    </div>
  </section>
}
function Reading({ fold }: { fold: Fold }) {
  const p = usePrefs(), learn = moduleEnabled('learn'), practice = moduleEnabled('practice')
  const now = [learn && (p.detail === 'focus' ? 'Short explanations' : 'Full explanations'), practice && (p.timed ? 'timer on' : 'timer off')].filter(Boolean).join(', ')
  return <>{fold('reading', 'Reading and practice', now[0].toUpperCase() + now.slice(1), () => <>
    {learn && <><Seg<Prefs['detail']> value={p.detail} onChange={(detail) => setPrefs({ detail })} options={[['focus', 'Short'], ['full', 'Full']]} />
      <p class="k-meta">Short shows one idea at a time, Full the complete explanation. Both can be opened up while you read.</p></>}
    {practice && <>
      <Switch on={p.timed} set={(timed) => setPrefs({ timed })}>Show a timer while practising</Switch>
      <Switch on={p.showPre2017} set={(showPre2017) => setPrefs({ showPre2017 })} about="2000 to 2016. Answers from GATE Overflow, not official keys">Include older papers</Switch>
      <Switch on={p.showOutside} set={(showOutside) => setPrefs({ showOutside })}>Include questions outside the 2027 syllabus</Switch>
    </>}
  </>)}</>
}

// ---------- the rest ----------
function Parts({ fold }: { fold: Fold }) {
  const all = useModules().filter((m) => m.available), off = all.filter((m) => !m.enabled)
  const flip = async (id: string, on: boolean) => { try { await patchModule(id, on); await refreshModules() } catch (e) { why(e) } }
  return <>{fold('parts', 'Parts of the app', off.length ? `Off: ${off.map((m) => MODULE[m.id]?.name ?? m.id).join(', ')}` : 'All on', () => <>
    {all.map((m) => <Switch on={m.enabled} set={(on) => void flip(m.id, on)} about={MODULE[m.id]?.about}>{MODULE[m.id]?.name ?? m.id}</Switch>)}
    <p class="k-meta">Turning a part off hides it. Nothing is deleted.</p>
  </>)}</>
}
function Data({ fold }: { fold: Fold }) {
  const [at, setAt] = useState(''), [busy, setBusy] = useState(false)
  const save = async () => {
    try {
      const url = URL.createObjectURL(new Blob([JSON.stringify(await exportAll(), null, 2)], { type: 'application/json' }))
      const a = document.createElement('a'); a.href = url; a.download = `gate27-export-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) { why(e) }
  }
  const images = async () => {
    setBusy(true)
    try {
      const left = [...new Set((await getBank()).flatMap((q) => q.images))], all = left.length; let n = 0, lost = 0
      const worker = async () => { while (left.length) { const u = left.pop()!; try { if (!(await fetch(u)).ok) lost++ } catch { lost++ } setAt(`${++n} of ${all} images`) } }
      await Promise.all([worker(), worker(), worker(), worker()])
      setAt(lost ? `${all - lost} of ${all} images saved. Try again for the rest.` : 'All images are saved on this device.')
    } catch (e) { why(e) }
    setBusy(false)
  }
  return <>{fold('data', 'Data and offline use', 'Export, question images', () => <>
    <button type="button" class="btn" onClick={save}>Export my data</button>
    <p class="k-meta">Everything you logged and answered, as one JSON file.</p>
    {moduleEnabled('practice') && <><button type="button" class="btn" disabled={busy} onClick={images}>Download question images</button>
      <p class="k-meta" role="status">{at || 'About 30 MB, so best on Wi-Fi. Questions with a figure then work offline.'}</p></>}
  </>)}</>
}

/** Notifications of this device. The times below are for every device. */
function PushButtons() {
  const key = useLoad(() => getVapid().catch(() => null), []).data, [say, setSay] = useState(''), [on, setOn] = useState(false), can = 'serviceWorker' in navigator && 'PushManager' in window
  const mine = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription()
  useEffect(() => { if (can) mine().then((s) => setOn(!!s)).catch(() => {}) }, [])
  const start = async () => {
    try {
      if ((await Notification.requestPermission()) !== 'granted') return setSay('Notifications are blocked for this app. Allow them in the settings of your browser or phone.')
      const raw = Uint8Array.from(atob(key.public_key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
      const sub = await (await navigator.serviceWorker.ready).pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })
      await addPushSubscription(sub.toJSON()); setOn(true); setSay('Reminders are on for this device.')
    } catch (e: any) { setSay(e?.message || 'Could not turn them on. Try again.') }
  }
  const stop = async () => {
    try { const sub = await mine(); if (sub) { await removePushSubscription(sub.endpoint); await sub.unsubscribe() } setOn(false); setSay('Reminders are off for this device.') } catch (e: any) { setSay(e?.message || 'Could not turn them off. Try again.') }
  }
  if (key === undefined) return null
  if (!can) return <p class="k-meta">This browser cannot show reminders. On an iPhone, add the app to the Home Screen first: in Safari use Share, then Add to Home Screen.</p>
  if (!key?.enabled) return <p class="k-meta">Reminders are not set up on the server yet. The times below are saved for when they are.</p>
  return <><button type="button" class="btn" onClick={on ? stop : start}>{on ? 'Turn off reminders' : 'Turn on reminders'}</button>
    <p class="k-meta" role="status">{say || 'For this device. On an iPhone, open the app from its Home Screen icon first.'}</p></>
}
