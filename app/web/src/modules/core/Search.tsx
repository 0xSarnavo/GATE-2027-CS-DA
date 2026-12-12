import { useEffect, useRef, useState } from 'preact/hooks'
import { search, type SearchResults } from '../../api'
import { Blank, LoadError, Row, Sec, Skeleton } from '../../kit'
import { go } from '../../router'
import { Header, Icon, plainText, useScreenName } from '../../ui'

/** About two lines around the first match, whole words only, with the match in bold. */
function Excerpt({ text, q }: { text: string; q: string }) {
  const s = plainText(text).replace(/\s+/g, ' ').replace(/\^(?=[+*])/g, '') // B^+ tree -> B+ tree
  const at = s.toLowerCase().indexOf(q.toLowerCase()), hit = Math.max(0, at)
  const start = hit > 50 ? s.indexOf(' ', hit - 40) + 1 : 0
  const far = hit + q.length + 80, more = far < s.length
  const end = more ? Math.max(hit + q.length, s.lastIndexOf(' ', far)) : s.length
  return <>{start > 0 && '…'}{at < 0 ? s.slice(start, end) : <>{s.slice(start, at)}<b>{s.slice(at, at + q.length)}</b>{s.slice(at + q.length, end)}</>}{more && '…'}</>
}
/** Subject of a chapter, from its id. */
const Subject = ({ id }: { id: string }) => <>{useScreenName('syllabus/' + id.split('.')[0])}</>

export default function Search({ query }: { query: URLSearchParams }) {
  const asked = query.get('q') ?? ''
  const [q, setQ] = useState(asked)
  const [found, setFound] = useState<{ q: string; r: SearchResults } | null>(null)
  const [error, setError] = useState('')
  const [again, retry] = useState(0)
  const box = useRef<HTMLInputElement>(null), wrote = useRef(asked)
  const term = q.trim(), short = term.length < 2
  // a search from the rail, or Back, changes the address; our own change of the address is not news
  useEffect(() => { if (asked !== wrote.current) { wrote.current = asked; setQ(asked) } }, [asked])
  useEffect(() => { box.current?.focus() }, [])
  useEffect(() => {
    let live = true
    const timer = setTimeout(() => {
      if (wrote.current !== q) { wrote.current = q; go('search' + (q ? '?q=' + encodeURIComponent(q) : ''), true) }
      setError('')
      if (short) { setFound(null); return }
      search(term).then((r) => { if (live) setFound({ q: term, r }) }).catch((e) => { if (live) { setFound(null); setError(e?.message || 'Failed to load') } })
    }, 200)
    return () => { live = false; clearTimeout(timer) }
  }, [q, again])
  const r = found?.r
  return <>
    <Header title="Search" onBack />
    <main class="page k-flush search">
      <div class="k-pad search-box"><input ref={box} type="search" aria-label="Search chapters, concepts, questions" placeholder="Search chapters, concepts, questions" enterkeyhint="search" autocomplete="off" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        {q && <button class="icon-btn" aria-label="Clear" onClick={() => { setQ(''); box.current?.focus() }}><Icon.close size={20} /></button>}</div>
      <div aria-live="polite" aria-busy={!short && found?.q !== term && !error}>
        {short ? <Blank>Type two letters or more.</Blank>
          : error ? <LoadError error={error} retry={() => retry((n) => n + 1)} />
          : !r ? <Skeleton rows={5} />
          : !r.chapters.length && !r.concepts.length && !r.questions.length ? <Blank>Nothing found for "{found!.q}".</Blank>
          : <>
            {r.chapters.length > 0 && <section><Sec title="Chapters" />{r.chapters.map((x) => <Row flat key={x.id} name={x.name} meta={x.parent_id ? <Subject id={x.id} /> : undefined} to={'syllabus/' + x.id} />)}</section>}
            {r.concepts.length > 0 && <section><Sec title="Concepts" />{r.concepts.map((x) => <Row flat key={x.topic_id + x.atom_id} name={x.name} meta={x.topic_name} to={`learn/${x.topic_id}/${x.atom_id}`} />)}</section>}
            {r.questions.length > 0 && <section class="search-q"><Sec title="Questions" />{r.questions.map((x) => <Row flat key={x.id} name={<Excerpt text={x.snippet} q={found!.q} />} meta={x.topic_name} to={'q/' + x.id} />)}</section>}
          </>}
      </div>
    </main>
  </>
}
