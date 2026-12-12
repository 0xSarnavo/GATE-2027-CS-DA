import { useState } from 'preact/hooks'
import { getVideoChapter, getVideoCourse, getVideoProgress, putVideoProgress } from '../../api'
import { Blank, Box, LoadError, Row, Sec, Skeleton } from '../../kit'
import { Header, toast, useLoad } from '../../ui'
import { mmss } from '../../util'
import { Go, Txt } from '../syllabus/data'
import { openVideo, type VideoClip } from './VideoPlayer'

type Video = VideoClip & { lang?: string; language?: string; channel?: string; published?: string; why?: string }

const long = (s: number) => { const m = Math.max(1, Math.round(s / 60)), h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min` }
const about = (v: Video) => [v.channel, (v.lang || v.language || 'en').toLowerCase() === 'en' ? 'English' : 'Hinglish', v.published?.slice(0, 4)].filter(Boolean).join(', ')

/** One video: the whole row plays it. A clip says where in the video it starts. */
function VideoRow({ v, name, start = 0 }: { v: Video; name?: string; start?: number }) {
  return <Row flat name={<Txt s={name || v.title || 'Video'} />} meta={<>{name && v.title ? <>{v.title}. </> : null}{about(v)}{start > 0 ? `, from ${mmss(start)}` : ''}</>}
    fact={v.duration_s ? long(v.duration_s) : undefined} onClick={() => openVideo({ ...v, start_s: start })} />
}
/** The videos found for one concept. */
export const ClipRows = ({ items }: { items: Video[] }) => <div>{items.map((v) => <VideoRow v={v} start={v.start_s || 0} />)}</div>

/** A whole lecture, with a way to start at one of its concepts when someone has noted where they are. */
function Lecture({ v, nameOf }: { v: Video; nameOf: (atom: string) => string }) {
  const [open, setOpen] = useState(false), points = (v.concepts ?? []).filter((c) => nameOf(c.atom_id)).sort((a, b) => a.start_s - b.start_s)
  return <div class="vd-one">
    <VideoRow v={v} />
    {points.length > 0 && <div class="k-pad"><div class="k-links"><button type="button" class="k-txt" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide the concepts' : 'Start at a concept'}</button></div></div>}
    {open && <div class="vd-points">{points.map((c) => <Row time={mmss(c.start_s)} name={<Txt s={nameOf(c.atom_id)} />} onClick={() => openVideo({ ...v, start_s: c.start_s })} />)}</div>}
  </div>
}

/** Videos of a chapter (shown inside its hub). */
export function VideoCatalog({ topic }: { topic: string }) {
  const { data, loading, error, reload } = useLoad(() => getVideoChapter(topic), [topic])
  if (error) return <LoadError error={error} retry={reload} />
  if (loading) return <Skeleton rows={4} />
  const all: { atom_id: string; name: string; video?: Video | null }[] = data?.concepts ?? [], clips = all.filter((c) => c.video)
  const full: Video[] = data?.full_lectures ?? [], more: Video[] = data?.more_videos ?? [], nameOf = (atom: string) => all.find((c) => c.atom_id === atom)?.name ?? ''
  if (!clips.length && !full.length && !more.length) return <Blank>No videos for this chapter yet.</Blank>
  return <div class="vd">
    {clips.length > 0 && <section><Sec title="By concept" /><div>{clips.map((c) => <VideoRow v={c.video!} name={c.name} start={c.video!.start_s || 0} />)}</div></section>}
    {full.length > 0 && <section><Sec title="Full lectures" />{full.map((v) => <Lecture v={v} nameOf={nameOf} />)}</section>}
    {more.length > 0 && <section><Sec title={clips.length || full.length ? 'More videos' : 'Videos'} />{more.map((v) => <Lecture v={v} nameOf={nameOf} />)}</section>}
  </div>
}

/** One lecture per chapter, in order, with what has been watched. */
export function VideoCourse({ subject }: { subject: string }) {
  const course = useLoad(() => getVideoCourse(subject), [subject])
  const progress = useLoad(() => getVideoProgress().catch(() => null), [])
  const [busy, setBusy] = useState('')
  const seen = (v: Video) => !!progress.data?.items?.find((p: any) => p.video_id === v.id)?.completed
  const tick = async (v: Video, on: boolean) => {
    if (!v.id || busy) return
    setBusy(v.id)
    try { await putVideoProgress(v.id, 0, on); await progress.reload() } catch { toast('Could not save it. Try again.') } finally { setBusy('') }
  }
  const chapters = ((course.data?.chapters ?? []) as any[]).map((c) => ({ id: c.id as string, name: c.name as string, clips: (c.full_lectures[0] ? [c.full_lectures[0]] : c.concepts.flatMap((x: any) => x.video ?? [])) as Video[] })).filter((c) => c.clips.length)
  return <>
    <Header title="Video course" sub={chapters.length ? 'One lecture for each chapter, in order.' : undefined} onBack />
    <main class="page k-flush vd">
      {course.error ? <LoadError error={course.error} retry={course.reload} /> : course.loading ? <Skeleton /> : !chapters.length ? <Blank action={<div class="k-links"><Go to={'syllabus/' + subject}>Open the chapters</Go></div>}>No videos for this subject yet.</Blank>
        : chapters.map((c) => <section>
          <Sec title={c.name} fact={<Go to={'syllabus/' + c.id}>Open chapter</Go>} />
          <div>{c.clips.map((v) => <Row flat name={<Txt s={v.title || 'Video'} />} meta={[about(v), v.duration_s && long(v.duration_s)].filter(Boolean).join(', ')} onClick={() => openVideo(v)}
            control={<button type="button" class="icon-btn" aria-pressed={seen(v)} aria-label={`Watched: ${v.title || 'video'}`} onClick={() => tick(v, !seen(v))}><Box state={seen(v) ? 'on' : undefined} label="" /></button>} />)}</div>
        </section>)}
    </main>
  </>
}
