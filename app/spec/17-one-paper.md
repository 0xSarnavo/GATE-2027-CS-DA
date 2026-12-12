# One paper, one hub, one move (design v3, Dec 2026)

Replaces the tab split of spec 10, the look of spec 09 (Nunito, path nodes, rings, tinted panels) and rules 4 and 6 of spec 13. Kept: black, white and orange only, light and dark equal, one primary action, at most 3 blocks above the fold, the concept order of spec 12, Focus and Full layers.

## The idea
1. **The paper is the map.** A GATE paper is 100 marks, so the syllabus is 100 cells in subject rows with the marks in the left margin. That drawing is the navigation, the progress and the priority order.
2. **One hub per chapter, one move per screen.** Everything about a chapter is on one page. A screen has at most one orange button, and it says what happens and how long it takes.
3. **Ink carries information, orange means "your next move", only pressable things have weight.**

## Navigation
| Tab | Holds |
|---|---|
| Today | one task or the next chapter, later today, cards, mixed questions. Door to Plan and Calendar |
| Syllabus | the paper (CS or DA), subjects, chapter hubs, Foundations, Search |
| Test | quick test, past paper, full mock, warm-up, drill, papers by year, results |
| You | Plan, Calendar, Progress, Log, Cards, Mistakes, Saved questions, My notes, Doubts, Reports, Settings |

Routes: `syllabus`, `syllabus/{subject}`, `syllabus/{chapter}`, and `/questions`, `/cards`, `/videos`, `/notes`, `/mistakes` below a chapter. A chapter id has a dot, a subject id has none. Every older route resolves in `nav.ts` (`resolveRoute`), one test per row.

## Covered: one definition (`web/src/marks.ts`)
- A chapter is covered at `clamp(ceil(questions / 5), 10, 20)` right answers. Partial progress fills cells on the way.
- Reading a concept fills nothing. A cell never empties with time; after 3 weeks its corner is clipped ("worth checking again").
- Sizes are average marks per paper, rounded so a sheet is always 100. CS and DA are never added together. DA rests on 3 papers, and the app says so.
- No screen computes progress itself.

## Rules for new screens
- Type: Schibsted Grotesk. Sizes 12, 14, 16, 18, 22, 56. Weight 900 for digits only.
- Orange: the one action, one marker of where it leads, the active part of a figure. Never text, links, tabs or tints. Green and red only after an answer (and in the exam palette). Gold only for something finished.
- A big numeral in the margin is always a quantity of the thing named. Order numbers sit in a box. Times have their own style.
- Titles wrap, never truncate. No line under a title unless it carries a fact.
- New cards are not "due". New cards come only from chapters that were begun.
- Copy: plain words, sentence case, verb and noun on buttons, no colon after the verb. Never "missed", "late", "overdue", "0%" or a count of what was not done.
- After a gap of 7 days Today opens once with a 5-minute start. Nothing changes the plan without a button that says so.
- A form that could not load what was saved shows an error, never an empty form.

## Where things are
`web/src/kit.tsx` (rows, cells, the move, boxes), `web/src/marks.ts`, `web/src/modules/syllabus/` (`continue.ts` decides what continues a chapter), `web/src/modules/planner/restart.ts`, `web/src/styles/`.
