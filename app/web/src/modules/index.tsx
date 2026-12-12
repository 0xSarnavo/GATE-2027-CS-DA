import { lazy } from 'preact/compat'
import { useEffect, useState } from 'preact/hooks'
import { getModules } from '../api'
import type { TabId } from '../nav'

type Screen = { /** Open when this module is on; with a list, when any of them is. */ module: string | string[]; component: any }
export const screens: Record<string, Screen> = {
  search: { module: 'core', component: lazy(() => import('./core/Search')) },
  today: { module: 'planner', component: lazy(() => import('./planner/Today')) },
  syllabus: { module: ['learn', 'practice'], component: lazy(() => import('./syllabus/Syllabus')) },
  you: { module: 'core', component: lazy(() => import('./core/You')) },
  learn: { module: 'learn', component: lazy(() => import('./learn/Learn')) },
  test: { module: 'practice', component: lazy(() => import('./test/Test')) },
  plan: { module: 'planner', component: lazy(() => import('./planner/Plan')) },
  calendar: { module: 'planner', component: lazy(() => import('./planner/Calendar')) },
  priority: { module: 'practice', component: lazy(() => import('./practice/Priority')) },
  drill: { module: 'practice', component: lazy(() => import('./practice/Drill')) },
  browse: { module: 'practice', component: lazy(() => import('./practice/Practice').then(m => ({ default: m.Browse }))) },
  q: { module: 'practice', component: lazy(() => import('./practice/Question')) },
  mistakes: { module: 'practice', component: lazy(() => import('./practice/Mistakes')) },
  cards: { module: 'review', component: lazy(() => import('./review/Cards')) },
  log: { module: 'habits', component: lazy(() => import('./habits/Log')) },
  stats: { module: 'habits', component: lazy(() => import('./habits/Stats')) },
  insights: { module: 'insights', component: lazy(() => import('./insights/Insights')) },
  settings: { module: 'core', component: lazy(() => import('./core/Settings')) },
  dev: { module: 'learn', component: lazy(() => import('./learn/Gallery').then(m => ({ default: m.AnimGallery }))) },
}
export const tabs: { id: TabId; label: string; module: Screen['module'] }[] = [
  { id: 'today', label: 'Today', module: 'planner' }, { id: 'syllabus', label: 'Syllabus', module: ['learn', 'practice'] },
  { id: 'test', label: 'Test', module: 'practice' }, { id: 'you', label: 'You', module: 'core' },
]
export interface ModuleInfo { id: string; available: boolean; enabled: boolean }
let modules: ModuleInfo[] = []
const listeners = new Set<() => void>()
export function setModules(items: ModuleInfo[]) { modules = items; listeners.forEach(fn => fn()) }
export function useModules() {
  const [, refresh] = useState(0)
  useEffect(() => { const fn = () => refresh(n => n + 1); listeners.add(fn); return () => { listeners.delete(fn) } }, [])
  return modules
}
export const moduleEnabled = (id: Screen['module']): boolean => Array.isArray(id) ? id.some(moduleEnabled) : id === 'core' || modules.some(m => m.id === id && m.enabled)
export async function refreshModules() { setModules((await getModules()).items) }
