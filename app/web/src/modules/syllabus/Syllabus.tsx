import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { Blank, LoadError, Skeleton } from '../../kit'
import { go } from '../../router'
import { setPrefs } from '../../store'
import type { Topic } from '../../types'
import { Header, Icon, SyncPill, useMedia } from '../../ui'
import { moduleEnabled } from '../index'
import { Questions } from '../practice/Practice'
import { Go, useSyllabus, useTitle, type Syl } from './data'
import { CardsPage, Hub, NotesPage, VideosPage } from './Hub'
import { PaperMove, PaperRows, PaperSwitch } from './Sheet'
import { Foundations, Subject } from './Subject'

/**
 * The paper as a map.
 *   syllabus                        the sheet: 100 marks, one cell each
 *   syllabus/{subject}              its chapters; /questions and /mistakes over all of them
 *   syllabus/{chapter}              the hub; /questions /mistakes /cards /videos /notes
 * A chapter id has a dot, a subject id never does. From 1240px the sheet stays at the left and the rest opens beside it.
 */
export default function Syllabus({ parts, query }: { parts: string[]; query: URLSearchParams }) {
  const { d, error, reload } = useSyllabus()
  const wide = useMedia('(min-width: 1240px)')
  const [id, section] = parts, want = query.get('paper')
  useEffect(() => { if (!id && (want === 'CS' || want === 'DA')) setPrefs({ paperView: want }) }, [id, want])
  const topic = id ? d?.topics.find((t) => t.id === id) : undefined
  // with nothing open, the wide window shows the subject the orange action leads into
  const shown = topic ?? (wide && d && !id ? d.topics.find((t) => t.id === (d.next?.parent_id ?? d.sheet?.rows[0]?.id ?? d.subjects[0]?.id)) : undefined)
  const subject = shown && (shown.parent_id ?? shown.id)
  const left = useRef<HTMLElement>(null)
  useEffect(() => { left.current?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }) }, [subject, wide, !d])
  useTitle(d ? (id ? topic?.name : 'Syllabus') : undefined)

  const waiting = error ? <LoadError error={error} retry={reload} /> : <Skeleton rows={id?.includes('.') ? 5 : 6} />
  const page = <Page key={parts.join('/')} {...{ d, id: id ?? shown?.id, topic: shown, section, query, waiting, wide }} root={!id} />
  if (wide) {
    const marker = d && shown && !shown.parent_id && !section && d.sheet?.rows.some((r) => r.id === shown.id && r.filled < r.cells) ? shown.id : undefined
    return (
      <div class="syl-two">
        <nav class="syl-left" aria-label="Syllabus" ref={left}>
          <div class="syl-top"><h2 class="k-title">Syllabus</h2><SyncPill /></div>
          {d?.sheet !== null && <PaperSwitch from={id ? undefined : 'syllabus'} />}
          {d ? <PaperRows d={d} marker={marker} sel={subject} /> : waiting}
        </nav>
        <div class="syl-right">{page}</div>
      </div>
    )
  }
  if (id) return page
  return (
    <>
      <Header title="Syllabus" right={<button class="icon-btn" aria-label="Search" onClick={() => go('search')}><Icon.search /></button>} />
      <main class="page k-flush syl">
        {d?.sheet !== null && <PaperSwitch from="syllabus" />}
        {d ? <><PaperMove d={d} /><PaperRows d={d} marker={d.next?.parent_id ?? undefined} /></> : waiting}
      </main>
    </>
  )
}

const SECTIONS: Record<string, { name: string; module: string; subject?: boolean }> = {
  questions: { name: 'Questions', module: 'practice', subject: true }, mistakes: { name: 'Questions', module: 'practice', subject: true },
  cards: { name: 'Cards', module: 'review' }, videos: { name: 'Videos', module: 'learn' }, notes: { name: 'Notes and formulas', module: 'learn' },
}

/** Whatever is open under the sheet: a subject, a chapter, or one part of either, with its bar and title. */
function Page({ d, id, topic, section, query, waiting, wide, root }: { d?: Syl; id?: string; topic?: Topic; section?: string; query: URLSearchParams; waiting: ComponentChildren; wide: boolean; root: boolean }) {
  const main = (children: ComponentChildren, c = '') => <main class={'page k-flush syl' + c}>{children}</main>
  if (!d) return <>{!(wide && root) && <Header crumb="Syllabus" title="" />}{main(waiting)}</>
  if (!topic) return root ? main(null) : <><Header crumb="Syllabus" title="Nothing here" />{main(<Blank action={<Go to="syllabus">Open the Syllabus</Go>}>There is no subject or chapter at this address.</Blank>)}</>

  const parent = topic.parent_id ? d.topics.find((t) => t.id === topic.parent_id) : undefined, chapter = topic.id.includes('.')
  const part = section ? SECTIONS[section] : undefined
  if (part && (chapter || part.subject)) return (
    <>
      <Header crumb={topic.name} title={part.name} />
      {main(!moduleEnabled(part.module) ? <Blank action={<Go to="settings">Open Settings</Go>}>This part is turned off.</Blank>
        : section === 'cards' ? <CardsPage ch={topic} /> : section === 'videos' ? <VideosPage ch={topic} /> : section === 'notes' ? <NotesPage ch={topic} />
        : <Questions topic={topic} topics={d.topics} query={query} mistakes={section === 'mistakes'} />)}
    </>
  )
  if (chapter) return <><Header crumb={parent?.name ?? 'Syllabus'} title={topic.name} />{main(<Hub key={id} d={d} ch={topic} />)}</>
  const found = topic.id === 'found'
  // beside the sheet a subject needs no way back to it
  const head = wide ? <div class="hdr-h syl-h"><h1>{topic.name}</h1>{found && <p class="k-meta">{ABOUT}</p>}</div> : <Header crumb="Syllabus" title={topic.name} sub={found ? ABOUT : undefined} />
  return <>{head}{main(found ? <Foundations d={d} /> : <Subject d={d} subject={topic} whole={root && !d.next} />)}</>
}
const ABOUT = 'Short refreshers. Not on the paper, but the chapters lean on them.'
