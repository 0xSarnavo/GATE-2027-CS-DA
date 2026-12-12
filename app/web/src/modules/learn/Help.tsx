/** "Help" for a concept or a question: copy it, look it up, ask about it. Rows for a sheet or for the reader's margin. */
import { useState } from 'preact/hooks'
import { addDoubt, isQueued } from '../../api'
import { Row } from '../../kit'
import { Field, Icon, plainText, Sheet, toast } from '../../ui'
import { moduleEnabled } from '../index'

/** What the help is about. `text` is copied and sent along, `query` is searched. */
export interface About { kind: 'question' | 'concept'; id: string; text: string; query: string }

const ASK = {
  question: "I'm preparing for GATE 2027 (CS and DA). Explain how to solve this question step by step in simple language, then give the answer and the common trap:",
  concept: "I'm preparing for GATE 2027 (CS and DA). Explain this concept simply, like I'm 15, then with one worked example with numbers, and how GATE asks it:",
}
const Out = ({ name, href }: { name: string; href: string }) => (
  <a class="k-row flat" href={href} target="_blank" rel="noopener noreferrer"><span class="k-b"><b>{name}</b></span><span class="k-r"><span class="k-chev"><Icon.chev size={16} /></span></span></a>
)

/** `onDoubt` opens the doubt form: inside a sheet that is the same sheet. */
export function AskRows({ about, onDoubt }: { about: About; onDoubt: () => void }) {
  const ask = encodeURIComponent(`${ASK[about.kind]}\n\n${plainText(about.text).slice(0, 1500)}`)
  const copy = async () => {
    try { await navigator.clipboard.writeText(plainText(about.text)); toast('Copied') }
    catch { toast('Could not copy. Press and hold the text to select it.') }
  }
  return <>
    <Row flat name="Copy text" onClick={copy} />
    <Out name="Search Google" href={`https://www.google.com/search?q=${encodeURIComponent(plainText(about.query).replace(/\s+/g, ' ').slice(0, 200) + ' GATE')}`} />
    <Out name="Ask ChatGPT" href={`https://chatgpt.com/?q=${ask}`} />
    <Out name="Ask Claude" href={`https://claude.ai/new?q=${ask}`} />
    {moduleEnabled('insights') && <Row flat name="Ask a doubt" onClick={onDoubt} />}
  </>
}

const focusIt = (el: HTMLElement | null) => el?.focus()
export function DoubtForm({ kind, id, onDone }: { kind: 'question' | 'concept' | 'chapter'; id: string; onDone: () => void }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try { const r = await addDoubt(kind, id, note.trim()); toast(isQueued(r) ? 'Saved offline, will sync' : 'Doubt saved'); onDone() }
    catch (e: any) { toast(e?.message || 'Could not save it. Try again.'); setBusy(false) }
  }
  return <>
    <Field label="What is unclear?"><textarea rows={5} ref={focusIt} value={note} onInput={(e) => setNote(e.currentTarget.value)} /></Field>
    <button type="button" class="btn primary block" disabled={!note.trim() || busy} onClick={save}>Save doubt</button>
  </>
}

/** The sheet itself, for a question. Put it outside <main>. */
export function HelpSheet({ about, onClose }: { about: About; onClose: () => void }) {
  const [doubt, setDoubt] = useState(false)
  return <Sheet title={doubt ? 'Ask a doubt' : 'Help with this'} onClose={onClose}>
    {doubt ? <DoubtForm kind={about.kind} id={about.id} onDone={onClose} /> : <div><AskRows about={about} onDoubt={() => setDoubt(true)} /></div>}
  </Sheet>
}
