import { getReports, getSettings, getToday, peek } from '../../api'
import { Row, useMarks, type RowProps } from '../../kit'
import { levelOf, xpTotal } from '../../queue'
import { Header, useLoad } from '../../ui'
import { dayDiff, fmtDate, today } from '../../util'
import { moduleEnabled, useModules } from '..'
import { waitingCards } from '../review/waiting'

/** "12 to 18 Dec", or "28 Dec to 3 Jan". */
const span = (a: string, b: string) => `${fmtDate(a, a.slice(0, 7) === b.slice(0, 7) ? { day: 'numeric' } : { day: 'numeric', month: 'short' })} to ${fmtDate(b, { day: 'numeric', month: 'short' })}`

/** Everything that is about the user and not about a chapter: the plan, the record, what to repeat, the inbox, settings. */
export default function You(_: { parts: string[]; query: URLSearchParams }) {
  useModules()
  const day = useLoad(() => getToday().catch(() => undefined), []).data
  const { sheet } = useMarks()
  const unread = useLoad(() => moduleEnabled('insights') ? getReports().then((r) => r?.unread ?? 0).catch(() => 0) : Promise.resolve(0), [], () => peek('/reports').then((r: any) => r?.unread)).data
  const cards = useLoad(() => moduleEnabled('review') ? waitingCards().catch(() => undefined) : Promise.resolve(undefined), []).data
  const exam = useLoad(getSettings, [], () => peek('/settings').then((r: any) => r?.settings ?? r)).data?.exam_date as string | undefined
  const left = exam ? dayDiff(today(), exam) : -1
  const points = xpTotal()
  const due = (n?: number) => n ? `${n} due` : undefined
  const groups: (RowProps & { on: string })[][] = [
    [
      { on: 'planner', name: 'Plan', meta: day?.week && `Week ${day.week.week_no}, ${span(day.week.start_date, day.week.end_date)}`, to: 'plan' },
      { on: 'planner', name: 'Calendar', to: 'calendar' },
    ],
    [
      { on: 'habits', name: 'Progress', fact: sheet?.covered ? `${sheet.covered} of 100` : undefined, to: 'stats' },
      { on: 'habits', name: 'Log and check-in', to: 'log' },
    ],
    [
      { on: 'review', name: 'Cards', fact: due(cards?.due.length) ?? (cards?.fresh.length ? `${cards.fresh.length} new` : undefined), to: 'cards' },
      { on: 'practice', name: 'Mistakes', fact: due(day?.due.mistakes), to: 'mistakes' },
      { on: 'learn', name: 'Saved questions', to: 'learn/bookmarks' },
      { on: 'learn', name: 'My notes', to: 'learn/notes' },
    ],
    [
      { on: 'insights', name: 'Doubts', to: 'insights' },
      { on: 'insights', name: 'Reports', count: unread || undefined, to: 'insights/reports' },
      { on: 'core', name: 'Settings', to: 'settings' },
    ],
  ]
  return <>
    <Header title="You" sub={points > 0 && `Level ${levelOf(points)}, ${points} points`} />
    <main class="page k-flush you">
      {left >= 0 && <div class="k-pad you-left">{left > 0 && <span class="k-display">{left}</span>}<p><b>{left > 1 ? 'days to the exam' : left ? 'day to the exam' : 'Exam day'}</b><br /><span class="k-meta">{fmtDate(exam!, { weekday: 'long', day: 'numeric', month: 'long' })}</span></p></div>}
      {groups.map((g) => g.filter((r) => moduleEnabled(r.on))).filter((g) => g.length).map((g) => <div>{g.map(({ on, ...row }) => <Row flat {...row} />)}</div>)}
    </main>
  </>
}
