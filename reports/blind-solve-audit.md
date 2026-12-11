# Blind-solve audit: 975 GATE CS PYQs vs official keys

## Method

- 6 independent blind solver agents answered all 975 CS PYQs (2017-2026, 15 papers x 65) from question text alone, WITHOUT seeing any answer key, each with a self-rated confidence (high/medium/low).
- A deterministic grader compared blind answers to the stored official keys: MCQ = letter match (any-of for list keys), MSQ = set equality, NAT = numeric within any official range, MTA = always correct. 44 questions have no stored key and 13 blind "?" answers are unscored.
- 2 isolated judge agents then re-solved every mismatch WITH the key visible and returned a verdict per item.

## Headline numbers

- Questions: 975 | blind-answered: 975 | scored: 918 | unscored: 57
- Blind match: **760** | mismatch: **158** | **blind match rate: 82.8%**
- Mismatch rate by blind confidence: high 11.2%, medium 46.9%, low 61.5%

| Year | match | mismatch | unscored | rate |
|---|---|---|---|---|
| 2017 | 111 | 18 | 1 | 86.0% |
| 2018 | 55 | 10 | 0 | 84.6% |
| 2019 | 53 | 5 | 7 | 91.4% |
| 2020 | 22 | 12 | 31 | 64.7% |
| 2021 | 94 | 28 | 8 | 77.0% |
| 2022 | 55 | 10 | 0 | 84.6% |
| 2023 | 54 | 11 | 0 | 83.1% |
| 2024 | 102 | 28 | 0 | 78.5% |
| 2025 | 105 | 19 | 6 | 84.7% |
| 2026 | 109 | 17 | 4 | 86.5% |

## Judge verdicts on the mismatches

- judged: 159 | key_right: **152** | blind_right: **3** | both_wrong: **1** | unjudgeable (figure-only): **3**
- judged items where question data (figure/table) was missing or OCR-garbled: 15
- suspected stored-key errors: 2021-CS1-q33, 2021-CS1-q64, 2021-CS2-q21, 2023-CS-q27

So of the mismatches, the official keys were confirmed correct in the vast majority; the stored keys look wrong/incomplete on: 2021-CS1-q33, 2021-CS1-q64, 2021-CS2-q21, 2023-CS-q27.

Note: 2023-CS-q27 stored key was malformed ([A,C,D,C,D]); fixed to [C,D] per judge verdict (official answer).

## All 158 mismatches (blind vs key, with judge verdict)

| id | type | blind | key | conf | judge verdict | judge answer |
|---|---|---|---|---|---|---|
| 2017-CS1-q12 | MCQ | "C" | "B" | high | key_right | "B" |
| 2017-CS1-q15 | MCQ | "C" | "B" | medium | key_right | "B" |
| 2017-CS1-q24 | NAT | 6.5 | {"ranges": [[3.0, 3.0]]} | high | key_right | 3 |
| 2017-CS1-q27 | MCQ | "C" | "D" | high | key_right | "D" |
| 2017-CS1-q28 | MCQ | "A" | "C" | high | key_right | "C" |
| 2017-CS1-q34 | MCQ | "C" | "D" | medium | key_right | "D" |
| 2017-CS1-q35 | MCQ | "C" | "A" | high | key_right | "A" |
| 2017-CS1-q41 | MCQ | "C" | "D" | high | key_right | "D" |
| 2017-CS1-q42 | MCQ | "B" | "A" | high | key_right | "A" |
| 2017-CS1-q52 | NAT | 3 | {"ranges": [[2.0, 2.0]]} | high | key_right | 2 |
| 2017-CS2-q14 | MCQ | "B" | "C" | high | key_right | "C" |
| 2017-CS2-q15 | MCQ | "B" | "D" | medium | key_right | "D" |
| 2017-CS2-q26 | MCQ | "D" | "A" | medium | key_right | "A" |
| 2017-CS2-q30 | MCQ | "A" | "B" | medium | key_right | "B" |
| 2017-CS2-q4 | MCQ | "A" | "B" | medium | key_right | "B" |
| 2017-CS2-q42 | MCQ | "D" | "B" | high | key_right | "B" |
| 2017-CS2-q44 | NAT | 70 | {"ranges": [[54.0, 54.0]]} | high | key_right | 54 |
| 2017-CS2-q65 | MCQ | "D" | "C" | medium | key_right | "C" |
| 2018-CS-q18 | MCQ | "A" | "B" | high | key_right | "B" |
| 2018-CS-q19 | MCQ | "D" | "A" | high | key_right | "A" |
| 2018-CS-q2 | MCQ | "D" | "A" | high | key_right | "A" |
| 2018-CS-q35 | NAT | 4 | {"ranges": [[34.0, 35.0]]} | high | key_right | 34 |
| 2018-CS-q50 | MCQ | "D" | "C" | high | key_right | "C" |
| 2018-CS-q57 | NAT | 6 | {"ranges": [[4.0, 4.0]]} | low | key_right | 4 |
| 2018-CS-q61 | NAT | 1024 | {"ranges": [[32.0, 32.0]]} | medium | key_right | 32 |
| 2018-CS-q62 | NAT | 1 | {"ranges": [[2.0, 2.0]]} | medium | key_right | 2 |
| 2018-CS-q63 | NAT | 70 | {"ranges": [[85.0, 85.0]]} | high | key_right | 85 |
| 2018-CS-q9 | MCQ | "C" | "A" | medium | key_right | "A" |
| 2019-CS-q41 | MCQ | "B" | "C" | high | key_right | "C" |
| 2019-CS-q51 | NAT | 1 | {"ranges": [[2.0, 2.0]]} | medium | key_right | 2 |
| 2019-CS-q56 | NAT | 5 | {"ranges": [[4.25, 4.25]]} | high | key_right | 4.25 |
| 2019-CS-q65 | NAT | 4 | {"ranges": [[1.0, 1.0]]} | low | key_right | 1 |
| 2019-CS-q7 | MCQ | "B" | "C" | medium | key_right | "C" |
| 2020-CS-q12 | MCQ | "C" | "A" | low | key_right | "A" |
| 2020-CS-q32 | NAT | 14 | {"ranges": [[19.0, 19.0]]} | high | key_right | 19 |
| 2020-CS-q40 | MCQ | "A" | "B" | high | key_right | "B" |
| 2020-CS-q47 | MCQ | "B" | "A" | medium | key_right | "A" |
| 2020-CS-q54 | NAT | 16 | {"ranges": [[14.0, 14.0]]} | high | key_right | 14 |
| 2020-CS-q56 | NAT | 15 | {"ranges": [[55.0, 55.0]]} | high | key_right | 55 |
| 2020-CS-q57 | NAT | 510 | {"ranges": [[511.0, 511.0]]} | high | key_right | 511 |
| 2020-CS-q59 | NAT | 100 | {"ranges": [[99.0, 99.0]]} | high | key_right | 99 |
| 2020-CS-q60 | NAT | 4.5 | {"ranges": [[5.25, 5.25]]} | high | key_right | 5.25 |
| 2020-CS-q62 | NAT | 5 | {"ranges": [[7.0, 7.0]]} | high | key_right | 7 |
| 2020-CS-q63 | NAT | 725 | {"ranges": [[154.5, 155.5]]} | high | key_right | 155 |
| 2020-CS-q9 | MCQ | "A" | "B" | high | key_right | "B" |
| 2021-CS1-q11 | MCQ | "B" | "C" | low | key_right | "C" |
| 2021-CS1-q20 | MCQ | "C" | "D" | medium | key_right | "D" |
| 2021-CS1-q22 | MSQ | "C,D" | ["D"] | high | key_right | ["D"] |
| 2021-CS1-q23 | MSQ | "A,C" | ["A"] | medium | key_right | ["A"] |
| 2021-CS1-q25 | MSQ | "B,C,D" | ["A", "C"] | high | key_right | ["A", "C"] |
| 2021-CS1-q27 | NAT | 6 | {"ranges": [[3.0, 3.0]]} | low | key_right | 3 |
| 2021-CS1-q33 | NAT | 820 | {"ranges": [[205.0, 205.0]]} | high | blind_right | 820 |
| 2021-CS1-q38 | MCQ | "B" | "A" | high | key_right | "A" |
| 2021-CS1-q39 | MCQ | "B" | "A" | low | key_right | "A" |
| 2021-CS1-q4 | MCQ | "B" | "A" | low | unjudgeable | null |
| 2021-CS1-q45 | MCQ | "C" | "D" | high | key_right | "D" |
| 2021-CS1-q48 | MCQ | "A" | "D" | low | key_right | "D" |
| 2021-CS1-q52 | MSQ | "A,D" | ["B", "C", "D"] | high | key_right | ["B", "C", "D"] |
| 2021-CS1-q57 | MSQ | "B,C" | ["C"] | medium | key_right | ["C"] |
| 2021-CS1-q60 | NAT | 5 | {"ranges": [[6.0, 6.0]]} | high | key_right | 6 |
| 2021-CS1-q62 | NAT | 1.618 | {"ranges": [[3.0, 3.0]]} | high | key_right | 3 |
| 2021-CS1-q64 | NAT | 0.14 | {"ranges": [[0.04, 0.04]]} | high | blind_right | 0.14 |
| 2021-CS2-q13 | MCQ | "B" | "C" | medium | key_right | "C" |
| 2021-CS2-q21 | MSQ | "A,B,D" | ["C"] | high | both_wrong | ["B", "C"] |
| 2021-CS2-q22 | MSQ | "A,B,C" | ["B", "C", "D"] | medium | key_right | ["B", "C", "D"] |
| 2021-CS2-q25 | MSQ | "B" | ["B", "D"] | high | key_right | ["B", "D"] |
| 2021-CS2-q3 | MCQ | "C" | "B" | high | key_right | "B" |
| 2021-CS2-q38 | MCQ | "D" | "B" | high | key_right | "B" |
| 2021-CS2-q4 | MCQ | "A" | "B" | low | key_right | "B" |
| 2021-CS2-q44 | MCQ | "A" | "C" | medium | key_right | "C" |
| 2021-CS2-q51 | MSQ | "C,D" | ["B", "C", "D"] | medium | key_right | ["B", "C", "D"] |
| 2021-CS2-q62 | NAT | 8 | {"ranges": [[6.0, 6.0]]} | high | key_right | 6 |
| 2021-CS2-q7 | MCQ | "B" | "A" | low | unjudgeable | null |
| 2022-CS-q12 | MCQ | "B" | "D" | medium | key_right | "D" |
| 2022-CS-q29 | NAT | 7 | {"ranges": [[5.0, 5.0]]} | high | key_right | 5 |
| 2022-CS-q47 | MSQ | "B,D" | ["A", "B", "C"] | medium | key_right | ["A", "B", "C"] |
| 2022-CS-q48 | MSQ | "B,D" | ["B", "C", "D"] | high | key_right | ["B", "C", "D"] |
| 2022-CS-q5 | MCQ | "C" | "B" | low | unjudgeable | null |
| 2022-CS-q52 | MSQ | "B,C" | ["A"] | low | key_right | ["A"] |
| 2022-CS-q54 | MSQ | "B,D" | ["A", "B", "D"] | high | key_right | ["A", "B", "D"] |
| 2022-CS-q55 | MSQ | "B,C,D" | ["B", "D"] | high | key_right | "B, D" |
| 2022-CS-q62 | NAT | 10 | {"ranges": [[0.0, 0.0]]} | medium | key_right | "0" |
| 2022-CS-q63 | NAT | 102 | {"ranges": [[153.0, 153.0]]} | high | key_right | "153" |
| 2023-CS-q10 | MCQ | "C" | "A" | low | key_right | "A" |
| 2023-CS-q17 | MCQ | "A" | "B" | high | key_right | "B" |
| 2023-CS-q18 | MCQ | "A" | "B" | medium | key_right | "B" |
| 2023-CS-q19 | MCQ | "B" | "C" | medium | key_right | "C" |
| 2023-CS-q30 | NAT | 0 | {"ranges": [[2.0, 2.0], [4.0, 4.0]]} | high | key_right | "2 (GATE also accepted 4)" |
| 2023-CS-q37 | MCQ | "C" | "D" | medium | key_right | "D" |
| 2023-CS-q39 | MCQ | "D" | "B" | high | key_right | "B" |
| 2023-CS-q42 | MCQ | "B" | "C" | high | key_right | "C" |
| 2023-CS-q44 | MCQ | "B" | "C" | low | key_right | "C" |
| 2023-CS-q59 | NAT | 7 | {"ranges": [[8.0, 8.0]]} | high | key_right | "8" |
| 2023-CS-q62 | NAT | 7 | {"ranges": [[6.0, 6.0]]} | high | key_right | "6" |
| 2024-CS1-q10 | MCQ | "C" | "A" | low | key_right | "6 (A)" |
| 2024-CS1-q20 | MCQ | "C" | "D" | low | key_right | "D" |
| 2024-CS1-q28 | MSQ | "B,D" | ["A", "C"] | medium | key_right | "A, C" |
| 2024-CS1-q36 | MCQ | "A" | "B" | high | key_right | "8.008 (B)" |
| 2024-CS1-q39 | MCQ | "B" | "D" | high | key_right | "D (7 blocks, 6 instructions)" |
| 2024-CS1-q48 | MSQ | "A,B,D" | ["B", "D"] | high | key_right | "B, D" |
| 2024-CS1-q50 | MSQ | "A,D" | ["B", "C"] | low | key_right | "B, C" |
| 2024-CS1-q63 | NAT | 0.643 | {"ranges": [[0.37, 0.38]]} | high | key_right | "0.375" |
| 2024-CS1-q9 | MCQ | "D" | "A" | high | key_right | "18 (A)" |
| 2024-CS2-q15 | MCQ | "C" | "A" | high | key_right | "A" |
| 2024-CS2-q18 | MCQ | "A" | "B" | high | key_right | "B (5/324)" |
| 2024-CS2-q22 | MCQ | "B" | "A" | medium | key_right | "A" |
| 2024-CS2-q29 | MSQ | "B" | ["B", "D"] | medium | key_right | "B, D" |
| 2024-CS2-q34 | NAT | 8 | {"ranges": [[5.0, 5.0]]} | high | key_right | "5" |
| 2024-CS2-q4 | MCQ | "A" | "C" | high | key_right | "C (2)" |
| 2024-CS2-q41 | MCQ | "C" | "B" | medium | key_right | "B" |
| 2024-CS2-q47 | MSQ | "A,B,D" | ["A", "B"] | high | key_right | "A, B" |
| 2024-CS2-q48 | MSQ | "C,D" | ["B", "C", "D"] | high | key_right | "B, C, D" |
| 2024-CS2-q50 | MSQ | "A,B" | ["C", "D"] | medium | key_right | "C, D" |
| 2024-CS2-q51 | MSQ | "B,D" | ["D"] | high | key_right | "D" |
| 2024-CS2-q56 | NAT | 33 | {"ranges": [[50.0, 50.0]]} | high | key_right | "50" |
| 2024-CS2-q59 | NAT | 6 | {"ranges": [[9.0, 9.0]]} | low | key_right | "9" |
| 2024-CS2-q6 | MCQ | "D" | "C" | high | key_right | "C (SPRQ)" |
| 2024-CS2-q60 | NAT | 4 | {"ranges": [[2.0, 2.0]]} | low | key_right | "2" |
| 2024-CS2-q62 | NAT | 3 | {"ranges": [[15.0, 15.0]]} | low | key_right | "15" |
| 2024-CS2-q64 | NAT | 2004 | {"ranges": [[1028.0, 1028.0]]} | high | key_right | "1028" |
| 2024-CS2-q65 | NAT | 7 | {"ranges": [[9.0, 9.0]]} | high | key_right | "9" |
| 2024-CS2-q8 | MCQ | "A" | "D" | low | key_right | "D (62.5%)" |
| 2025-CS1-q27 | MSQ | "A,B" | ["A", "B", "C"] | low | key_right | "A, B, C" |
| 2025-CS1-q40 | MCQ | "C" | "A" | low | key_right | "A (E3)" |
| 2025-CS1-q44 | MCQ | "D" | "C" | high | key_right | "C" |
| 2025-CS1-q51 | NAT | 65536 | {"ranges": [[65468.0, 65468.0]]} | medium | key_right | "65468" |
| 2025-CS1-q52 | NAT | 5 | {"ranges": [[6.0, 6.0]]} | high | key_right | "6" |
| 2025-CS1-q53 | NAT | 5.4 | {"ranges": [[11.83, 11.87]]} | low | key_right | "11.85" |
| 2025-CS1-q60 | NAT | 6 | {"ranges": [[7.0, 8.0]]} | low | key_right | "8" |
| 2025-CS1-q64 | NAT | 6 | {"ranges": [[5.0, 5.0]]} | low | key_right | "5" |
| 2025-CS2-q10 | MCQ | "B" | "C" | low | key_right | "C (Q,R,T,V)" |
| 2025-CS2-q19 | MCQ | "B" | "D" | high | key_right | "D" |
| 2025-CS2-q20 | MCQ | "B" | "A" | high | key_right | "A (1)" |
| 2025-CS2-q31 | MSQ | "D" | ["A", "B", "C"] | low | key_right | "A, B, C" |
| 2025-CS2-q34 | NAT | 15.625 | {"ranges": [[250.0, 250.0]]} | medium | key_right | "250" |
| 2025-CS2-q40 | MCQ | "A" | "C" | high | key_right | "C" |
| 2025-CS2-q41 | MCQ | "C" | "D" | medium | key_right | "D" |
| 2025-CS2-q50 | MSQ | "B,C" | ["B", "C", "D"] | medium | key_right | "B, C, D" |
| 2025-CS2-q51 | MSQ | "C" | ["C", "D"] | high | key_right | "C, D" |
| 2025-CS2-q53 | MSQ | "B,D" | ["B"] | high | key_right | "B" |
| 2025-CS2-q60 | NAT | 7 | {"ranges": [[6.0, 6.0]]} | high | key_right | "6" |
| 2026-CS1-q20 | MSQ | "B" | ["B", "D"] | high | key_right | "B, D" |
| 2026-CS1-q25 | MSQ | "A,B" | ["A", "B", "C"] | high | key_right | "A, B, C" |
| 2026-CS1-q29 | MSQ | "C" | ["A", "C"] | high | key_right | "A, C" |
| 2026-CS1-q42 | MCQ | "C" | "D" | low | key_right | "D" |
| 2026-CS1-q45 | MCQ | "C" | "B" | high | key_right | "B (21)" |
| 2026-CS1-q46 | MSQ | "A,B,C" | ["A", "C", "D"] | high | key_right | "A, C, D" |
| 2026-CS1-q51 | MSQ | "B,C" | ["C"] | high | key_right | "C" |
| 2026-CS1-q59 | NAT | 23.3 | {"ranges": [[77.3, 77.3]]} | high | key_right | "77.3" |
| 2026-CS1-q60 | NAT | 73 | {"ranges": [[95.0, 95.0]]} | high | key_right | "95" |
| 2026-CS2-q19 | MCQ | "D" | "A" | high | key_right | "A" |
| 2026-CS2-q41 | MCQ | 5 | "D" | medium | key_right | "D (= 5)" |
| 2026-CS2-q45 | MCQ | "C" | "A" | low | key_right | "A" |
| 2026-CS2-q46 | MCQ | "D" | "A" | high | key_right | "A" |
| 2026-CS2-q47 | MSQ | "A,D" | ["C", "D"] | low | key_right | "C, D" |
| 2026-CS2-q56 | NAT | 1024 | {"ranges": [[128.0, 128.0]]} | low | key_right | "128" |
| 2026-CS2-q58 | NAT | 3 | {"ranges": [[4.0, 4.0]]} | medium | key_right | "4" |
| 2026-CS2-q59 | NAT | 4 | {"ranges": [[6.0, 6.0]]} | medium | key_right | "6" |

## Unscored (57)

- 2017-CS1-q65 (MCQ): blind gave up (?)
- 2019-CS-q10 (MCQ): blind gave up (?)
- 2019-CS-q15 (MCQ): no official key
- 2019-CS-q16 (MCQ): no official key
- 2019-CS-q22 (MCQ): no official key
- 2019-CS-q31 (MCQ): no official key
- 2019-CS-q38 (MCQ): no official key
- 2019-CS-q39 (MCQ): no official key
- 2020-CS-q1 (MCQ): no official key
- 2020-CS-q10 (MCQ): no official key
- 2020-CS-q11 (MCQ): no official key
- 2020-CS-q13 (MCQ): no official key
- 2020-CS-q14 (MCQ): no official key
- 2020-CS-q16 (MCQ): no official key
- 2020-CS-q18 (MCQ): no official key
- 2020-CS-q19 (MCQ): no official key
- 2020-CS-q2 (MCQ): no official key
- 2020-CS-q20 (MCQ): no official key
- 2020-CS-q21 (MCQ): no official key
- 2020-CS-q22 (MCQ): no official key
- 2020-CS-q23 (MCQ): no official key
- 2020-CS-q24 (MCQ): no official key
- 2020-CS-q25 (MCQ): no official key
- 2020-CS-q26 (MCQ): no official key
- 2020-CS-q3 (MCQ): no official key
- 2020-CS-q36 (MCQ): no official key
- 2020-CS-q37 (MCQ): no official key
- 2020-CS-q4 (MCQ): no official key
- 2020-CS-q41 (MCQ): no official key
- 2020-CS-q42 (MCQ): no official key
- 2020-CS-q43 (MCQ): no official key
- 2020-CS-q44 (MCQ): no official key
- 2020-CS-q45 (MCQ): no official key
- 2020-CS-q49 (MCQ): no official key
- 2020-CS-q5 (MCQ): no official key
- 2020-CS-q50 (MCQ): no official key
- 2020-CS-q6 (MCQ): no official key
- 2020-CS-q7 (MCQ): no official key
- 2020-CS-q8 (MCQ): no official key
- 2021-CS1-q51 (MSQ): no official key
- 2021-CS1-q9 (MCQ): no official key
- 2021-CS2-q10 (MCQ): no official key
- 2021-CS2-q11 (MCQ): no official key
- 2021-CS2-q19 (MCQ): no official key
- 2021-CS2-q30 (NAT): no official key
- 2021-CS2-q40 (MCQ): no official key
- 2021-CS2-q65 (NAT): blind gave up (?)
- 2025-CS1-q21 (MSQ): blind gave up (?)
- 2025-CS1-q55 (NAT): blind gave up (?)
- 2025-CS1-q57 (NAT): blind gave up (?)
- 2025-CS1-q9 (MCQ): blind gave up (?)
- 2025-CS2-q4 (MCQ): blind gave up (?)
- 2025-CS2-q56 (NAT): blind gave up (?)
- 2026-CS1-q7 (MCQ): blind gave up (?)
- 2026-CS2-q2 (MCQ): blind gave up (?)
- 2026-CS2-q7 (MCQ): blind gave up (?)
- 2026-CS2-q8 (MCQ): blind gave up (?)
