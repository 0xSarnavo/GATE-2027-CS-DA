import { render } from 'preact'
import { Suspense } from 'preact/compat'
import { useEffect, useState } from 'preact/hooks'
import './styles.css'
import { me, login, locallySignedOut, setUnauthHandler, startSync, ApiError } from './api'
import { useRoute, go, setNavToast } from './router'
import { isFullScreen } from './nav'
import { Skeleton } from './kit'
import { Header, TabBar, Toasts, Field, toast, Logo } from './ui'
import { Rejected } from './rejected'
import { reloadWhenFree, UpdateCard, UpdatedNote } from './update'
import { setSync, applyTheme } from './store'
import { screens, moduleEnabled, refreshModules, setModules, tabs, useModules } from './modules'
import { getOnboardingStatus } from './api'
import Onboarding from './modules/planner/Onboarding'
import { VideoPlayer } from './modules/learn/VideoPlayer'
import { startActiveTime } from './active-time'

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('')
  const submit = async (e: Event) => {
    e.preventDefault(); setBusy(true); setErr('')
    try { await login(pw.trim().replace(/^[`'"]+|[`'"]+$/g, '')); onDone() }
    catch (x) { setErr(x instanceof ApiError && x.status === 429 ? 'Too many attempts. Wait a few minutes, then try again.' : x instanceof ApiError ? 'That password did not work. Check it and try again.' : "Can't reach the server. Check your connection and try again.") }
    setBusy(false)
  }
  return (
    <main class="login">
      <form onSubmit={submit}>
        <Logo />
        <h1 class="k-title">GATE 27</h1>
        <p class="k-meta">GATE 2027 prep. One day at a time.</p>
        <Field label="Password">
          <input type="password" autoFocus autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck={false} aria-invalid={!!err} value={pw} onInput={(e) => setPw((e.target as HTMLInputElement).value)} />
        </Field>
        {err && <p class="err" role="alert">{err}</p>}
        <button class="btn primary block" disabled={busy || !pw}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </main>
  )
}

function Shell() {
  const r = useRoute()
  const [first, ...rest] = r.parts
  useModules()
  const firstTab = tabs.find((t) => moduleEnabled(t.module))!.id
  const tab = first || firstTab
  const full = isFullScreen(r.raw)
  useEffect(() => { if (!first) go(firstTab, true)
    // a route change must never leave the page scroll-locked (nothing locks body today; this is the safety net)
    for (const el of [document.documentElement, document.body]) { el.style.removeProperty('overflow'); el.style.removeProperty('position'); el.style.removeProperty('top') }
    // the window title is the page's h1, which may have to wait for the screen to load
    let tries = 0
    const t = setInterval(() => { const h = document.querySelector('.app h1')?.textContent; if (h || ++tries > 20) { document.title = h ? `${h} - GATE 27` : 'GATE 27'; clearInterval(t) } }, 100)
    return () => clearInterval(t)
  }, [r.raw])
  const { module, component: Screen } = screens[tab] ?? {}
  const body = !Screen || !moduleEnabled(module)
    ? <><Header title={Screen ? 'This part is turned off' : 'Nothing here'} onBack /><main class="page"><p class="k-meta">{Screen ? 'You can turn it on in Settings.' : 'This address does not lead anywhere.'}</p></main></>
    : tab === 'plan' ? <Screen date={rest[0]} />
    : tab === 'q' ? <Screen id={rest[0]} query={r.query} />
    : tab === 'log' ? <Screen tab={rest[0]} />
    : tab === 'dev' ? <><Header title="Animation gallery" onBack /><Screen /></>
    : <Screen parts={rest} query={r.query} />
  return (
    // data-screen lets a screen's own stylesheet set its width on wide windows
    <div class={'app' + (full ? ' notabs' : '')} data-screen={tab === 'learn' && full && rest[0] !== 'readiness' ? 'reader' : tab}>
      <a class="skip" href="#/" onClick={(e) => { e.preventDefault(); const m = document.querySelector('main'); if (m) { m.tabIndex = -1; m.focus() } }}>Skip to content</a>
      <Suspense fallback={<main class="page k-flush wait"><Skeleton /></main>}>{body}</Suspense>
      <TabBar hidden={full} />
      <div class="toast-slot"><UpdateCard /><UpdatedNote /></div>
      <Rejected />
      <Toasts />
      <VideoPlayer />
    </div>
  )
}

function App() {
  const [st, setSt] = useState<'boot' | 'login' | 'setup' | 'ready'>('boot')
  const enter = async () => { await refreshModules(); const status = await getOnboardingStatus(); setSt(status.needs_setup ? 'setup' : 'ready') }
  useEffect(() => {
    setUnauthHandler(() => setSt('login'))
    if (locallySignedOut()) { setSt('login'); return }
    me().then(enter).catch(async (e) => {
      if (e instanceof ApiError && e.status === 401) { setSt('login'); return }
      try { await refreshModules(); const status = await getOnboardingStatus(); setSt(status.needs_setup ? 'setup' : 'ready') }
      catch { setModules(['planner','practice','learn','review','mocks','habits'].map(id => ({ id, available: true, enabled: true }))); setSt('ready') }
    })
  }, [])
  useEffect(() => { if (st === 'ready') { startSync(); startActiveTime() } }, [st])
  if (st === 'boot') return <div class="app"><main class="page k-flush wait"><Skeleton /></main></div>
  if (st === 'login') return <Login onDone={() => { enter().catch(() => setSt('ready')) }} />
  if (st === 'setup') return <Onboarding done={() => setSt('ready')} />
  return <Shell />
}

applyTheme()
// keyboard: lift fixed bars above it and hide the tab bar while typing; Android/iOS differ on resizing, so measure
if (window.visualViewport) {
  const vv = window.visualViewport, root = document.documentElement
  const sync = () => {
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
    const active = document.activeElement as HTMLElement | null
    const typing = active?.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea, select') ?? false
    root.style.setProperty('--kb', kb + 'px'); root.style.setProperty('--vvh', Math.round(vv.height) + 'px')
    // a short window on a desktop is not a keyboard
    root.classList.toggle('kb-open', kb > 120 || (typing && innerWidth < 1000 && vv.height < screen.height * .75))
  }
  vv.addEventListener('resize', sync); vv.addEventListener('scroll', sync)
  addEventListener('focusin', sync); addEventListener('focusout', () => setTimeout(sync, 0))
  sync()
}
setNavToast((m) => toast(m))
render(<App />, document.getElementById('app')!)

if ('serviceWorker' in navigator && !import.meta.env.DEV) {
  addEventListener('load', async () => {
    const reg = await navigator.serviceWorker.register('/sw.js').catch(() => null)
    if (!reg) return
    const watch = (w: ServiceWorker | null) => w?.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) setSync({ updateReady: true })
    })
    if (reg.waiting && navigator.serviceWorker.controller) setSync({ updateReady: true })
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
    reg.addEventListener('updatefound', () => watch(reg.installing))
    let reloading = false
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading) { reloading = true; reloadWhenFree() } })
  })
}
void toast
