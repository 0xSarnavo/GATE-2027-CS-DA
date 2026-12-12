import type { ComponentChildren } from 'preact'
import { useState } from 'preact/hooks'
import { getConcepts, getDoubts, getReports, getTopics, patchDoubt, patchReport } from '../../api'
import { Blank, LoadError, Sec, Skeleton, Tap } from '../../kit'
import { Md } from '../../md'
import { Title } from '../../tasks'
import { Header, Icon, toast, useLoad } from '../../ui'
import { cx, dayOf, fmtDate } from '../../util'

export default function Insights({ parts = [] }: { parts?: string[] }) { return parts[0] === 'reports' ? <Reports /> : <Doubts /> }

const dm = (d: string) => fmtDate(dayOf(d), { day: 'numeric', month: 'short' })
/** A row that opens its text in place. The row is a heading, because the text under it can have headings of its own. */
const Item = ({ open, fresh, name, meta, onClick, children }: { open: boolean; fresh: boolean; name: ComponentChildren; meta: ComponentChildren; onClick: () => void; children: ComponentChildren }) => (
  <div class={cx('tdy-more', open && 'open')}>
    <h3 class="ins-h"><button type="button" class="k-row flat" aria-expanded={open} onClick={onClick}><span class="k-b">{name}<span class="k-meta">{meta}</span></span>
      <span class="k-r">{fresh && <b>New</b>}<span class="tdy-down" aria-hidden="true"><Icon.chev size={16} /></span></span></button></h3>
    {open && <div class="k-pad ins-in">{children}</div>}
  </div>
)

// ---------- doubts ----------
interface Doubt { id: string; ref_type: 'question' | 'concept' | 'chapter'; ref_id: string; note: string; answer_md: string | null; status: string; read_at: string | null; created_at: string }
/** Where the doubt came from: its route, and a name for it. */
function source(d: Doubt, topic: (id: string) => string | undefined, concept: Map<string, string>) {
  const [a, b] = d.ref_id.split('/')
  if (d.ref_type === 'chapter') return { to: 'syllabus/' + a, name: topic(a) ?? 'Chapter' }
  if (d.ref_type === 'concept') return { to: `learn/${a}/${b}`, name: concept.get(d.ref_id) ?? topic(a) ?? 'Concept' }
  const m = /^(\d{4})-([A-Z]+\d*)-q(\d+)$/.exec(d.ref_id)
  return { to: 'q/' + d.ref_id, name: m ? `${m[1]} ${m[2]}, question ${m[3]}` : 'Practice question' }
}

function Doubts() {
  const { data, error, reload } = useLoad(getDoubts, [])
  const names = useLoad(async () => {
    const [t, c] = await Promise.all([getTopics().catch(() => []), getConcepts().catch(() => ({ items: [] }))])
    return { topics: new Map(t.map((x) => [x.id, x.name])), concepts: new Map(c.items.map((x) => [`${x.topic_id}/${x.atom_id}`, x.name])) }
  }, []).data
  const [open, setOpen] = useState(''), [read, setRead] = useState<string[]>([])
  const items = (data?.items ?? []) as Doubt[], fresh = (d: Doubt) => d.status === 'answered' && !d.read_at && !read.includes(d.id)
  const look = (d: Doubt) => {
    setOpen(open === d.id ? '' : d.id)
    if (fresh(d)) { setRead([...read, d.id]); patchDoubt(d.id, { read: true }).catch((e: any) => { setRead((r) => r.filter((x) => x !== d.id)); toast(e?.message || 'Could not mark it as read.') }) }
  }
  const line = (d: Doubt) => { const s = source(d, (id) => names?.topics.get(id), names?.concepts ?? new Map()); return <>{s.name}, {dm(d.created_at)}</> }
  const from = (d: Doubt) => source(d, (id) => names?.topics.get(id), names?.concepts ?? new Map()).to
  const answered = items.filter((d) => d.answer_md), waiting = items.filter((d) => !d.answer_md)
  return <><Header title="Doubts" onBack /><main class="page k-flush ins">
    {!data ? error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={4} />
      : !items.length ? <Blank action={<Tap class="btn" to="syllabus">Open the Syllabus</Tap>}>No doubts yet. When something is unclear, tap Help on a concept or a question, then Ask a doubt.</Blank> : <>
      {answered.length > 0 && <><Sec title="Answered" />{answered.map((d) => (
        <Item key={d.id} open={open === d.id} fresh={fresh(d)} name={<span class="ins-t"><Title s={d.note} /></span>} meta={line(d)} onClick={() => look(d)}>
          <Md text={d.answer_md!} /><p class="k-links"><Tap class="k-txt" to={from(d)}>Open the {d.ref_type}</Tap></p>
        </Item>
      ))}</>}
      {waiting.length > 0 && <><Sec title="Waiting for an answer" />{waiting.map((d) => (
        <Tap class="k-row flat" to={from(d)} key={d.id}><span class="k-b"><span class="ins-t"><Title s={d.note} /></span><span class="k-meta">{line(d)}</span></span><span class="k-r"><span class="k-chev"><Icon.chev size={16} /></span></span></Tap>
      ))}</>}
    </>}
  </main></>
}

// ---------- reports ----------
interface Report { id: string; kind: string; period_start: string; period_end: string; title: string; body_md: string; read_at: string | null }
const KIND: Record<string, string> = { daily: 'Day', weekly: 'Week', monthly: 'Month' }
function Reports() {
  const { data, error, reload } = useLoad(getReports, [])
  const [open, setOpen] = useState(''), [read, setRead] = useState<string[]>([])
  const items = (data?.items ?? []) as Report[], fresh = (r: Report) => !r.read_at && !read.includes(r.id)
  const look = (r: Report) => {
    setOpen(open === r.id ? '' : r.id)
    if (fresh(r)) { setRead([...read, r.id]); patchReport(r.id, true).catch((e: any) => { setRead((x) => x.filter((y) => y !== r.id)); toast(e?.message || 'Could not mark it as read.') }) }
  }
  return <><Header title="Reports" onBack /><main class="page k-flush ins">
    {!data ? error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={4} />
      : !items.length ? <Blank>No reports yet. A look back at your day, week or month shows up here once it is written.</Blank>
      : <div><h2 class="sr">Newest first</h2>{items.map((r) => (
        <Item key={r.id} open={open === r.id} fresh={fresh(r)} name={<b><Title s={r.title} /></b>} meta={`${KIND[r.kind] ?? r.kind}, ${r.period_start === r.period_end ? dm(r.period_start) : `${dm(r.period_start)} to ${dm(r.period_end)}`}`} onClick={() => look(r)}><Md text={r.body_md} /></Item>
      ))}</div>}
  </main></>
}
