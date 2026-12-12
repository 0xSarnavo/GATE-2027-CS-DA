import { MarksRow, type useMarks } from '../../kit'
import { paperSheet } from '../../marks'
import { today } from '../../util'

/** Where the orange action leads: the subject of this chapter with its cells, the marker on the next one. A subject of the other paper is drawn with that paper's marks. */
export function SubjectOf({ chapter, m }: { chapter?: string | null; m: ReturnType<typeof useMarks> }) {
  if (!chapter) return null
  const { sheet, topics, weightage, paper } = m, id = chapter.split('.')[0]
  if (!topics || !weightage) return m.loading && !m.error ? <div class="tdy-where wait" /> : null
  const row = sheet?.rows.find((r) => r.id === id) ?? paperSheet(paper === 'CS' ? 'DA' : 'CS', topics, weightage, today())?.rows.find((r) => r.id === id)
  return row ? <div class="tdy-where"><MarksRow row={row} next to={'syllabus/' + id} /></div> : null
}
