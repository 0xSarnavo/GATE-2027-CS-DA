import { useState } from 'preact/hooks'
import { getMistakes, getQuestion, isQueued, reviewMistake } from '../../api'
import { Blank, LoadError, Skeleton } from '../../kit'
import { setQueue } from '../../queue'
import { back, go } from '../../router'
import type { Mistake, Q } from '../../types'
import { Header, toast, useLoad } from '../../ui'
import { QuestionView } from './Question'

/** The mistakes that are due, one question after the other. */
export default function Mistakes() {
  const { data, error, reload } = useLoad(async () => {
    const withQ: Mistake[] = []
    for (const m of await getMistakes(true)) { try { withQ.push({ ...m, question: m.question ?? (await getQuestion(m.question_id)) }) } catch { /* a question that can't be read is left out */ } }
    setQueue(withQ.map((m) => m.question!.id)); return withQ
  }, [])
  const [i, setI] = useState(0), [right, setRight] = useState(0), [tried, setTried] = useState(0)
  const exit = () => back(() => go('today'))
  if (!data) return <><Header title="Mistakes" mid={<span />} onBack={exit} /><main class="page k-flush">{error ? <LoadError error={error} retry={reload} /> : <Skeleton kind="text" rows={5} />}</main></>
  const m = data[i], left = data.length - tried
  if (!m) return (
    <><Header mid={<span />} onBack={exit} /><main class="page k-flush"><div class="k-pad rv-end">
      <h1 class="k-title">{tried ? `${right} of ${tried} right` : 'Mistakes'}</h1>
      {!data.length ? <Blank>No mistakes are due. Wrong answers come back here after a day.</Blank>
        : <p class="k-meta">{tried ? 'They come back here when it is time to check them again.' : ''}{left > 0 ? ` ${left === 1 ? '1 is' : `${left} are`} still open.` : ''}</p>}
      <div class="ex-do"><button type="button" class="btn primary block" onClick={exit}>Done</button></div>
    </div></main></>
  )
  return (
    <QuestionView key={m.id} q={m.question as Q} onExit={exit} nextLabel={i + 1 < data.length ? 'Next question' : 'Finish'} onNext={() => setI(i + 1)}
      onResult={(ok) => { setTried(tried + 1); if (ok) setRight(right + 1); reviewMistake(m.id, ok).then((r) => { if (isQueued(r)) toast('Saved offline, will sync') }).catch(() => toast('Could not save that. Try again later.')) }} />
  )
}
