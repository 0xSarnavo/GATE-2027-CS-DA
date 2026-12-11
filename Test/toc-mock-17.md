# TOC Mock — 17 Questions (Theory of Computation only)

Source format mirrors `gate-mock-test.html` `questions[]` entries so we can generate
`toc-mock-test.html` later mechanically.

Fields per question: `number`, `type` (MCQ/MSQ/NAT), `html`, `options[]`, `visual` (svg/mermaid), `answer`, `explanation`, `notice`.

---

## Q1 — MCQ — ✅ filled (PDA, from user's sheet image)

**Question:** Consider the following PDA that accepts the language L. Which of the following is correct?

**Transitions (input, pop → push):**
- q1 → q2: ε, ε → S
- q2 loop: a, ε → a
- q2 → q3: ε, ε → ε
- q3 loop: b, a → ε
- q3 → q4 (accept): ε, S → ε
- q4 loop: c, ε → ε
- q2 → q5: ε, ε → ε
- q5 loop: b, ε → ε
- q5 → q6: ε, ε → ε
- q6 loop: c, a → ε
- q6 → q7 (accept): ε, S → ε

**Options:**
- A) L = {aⁱbʲcᵏ | i,j,k ≥ 1 and i=j or i=k}
- B) L = {aⁱbʲcᵏ | i,j,k ≥ 1 and i=j and i=k}
- C) L = {aⁱbʲcᵏ | i,j,k ≥ 0 and i=j or i=k}
- D) L = {aⁱbʲcᵏ | i,j,k ≥ 0 and i=j}

**Visual:** inline SVG in `toc-questions.json` (rendered in `toc-mock-test.html`); PNG/SVG exports at `Test/q1_pda.png`, `Test/q1_pda.svg`

```
             ┌── b,a→ε ──┐              ┌── c,ε→ε ──┐
             ▼           │              ▼           │
 ──▶ (q1)   (q3) ────────┴─ε,S→ε──▶ ((q4))
     │ ε,ε→S      ▲
     ▼           │ ε,ε→ε
    (q2) ────────┘
     │└─ a,ε→a (loop)
     │ ε,ε→ε
     ▼
    (q5) ──ε,ε→ε──▶ (q6) ──ε,S→ε──▶ ((q7))
     └─ b,ε→ε (loop)   └─ c,a→ε (loop)
```

**Answer:** C

**Explanation:** Two accepting paths.
- Upper (q1→q2→q3→q4): push S; read aⁱ pushing a's; b's pop a's ⇒ j=i; pop S; then cᵏ any k≥0 → **aⁱbⁱcᵏ**
- Lower (q1→q2→q5→q6→q7): read aⁱbʲ freely; c's pop a's ⇒ k=i; pop S → **aⁱbʲcⁱ**
- Union: {aⁱbʲcᵏ | i,j,k ≥ 0 and (i=j or i=k)} → option C (ε-moves allow zero a's/b's, so ≥ 0, not ≥ 1).

---

## Q2 — MCQ — ✅ filled

**Question:** Consider the following three languages. What is the relation between L₁, L₂ and L₃?

- L₁ = { w | w ∈ {a, b}* and w = wᴿ } — all palindromes over {a,b} (incl. ε)
- L₂ = { w wᴿ | w ∈ {a, b}* } — even-length palindromes
- L₃ = { w (a+b) wᴿ | w ∈ {a, b}* } — odd-length palindromes (middle char a or b)

**Options:**
- A) L₂ ⊂ L₁ and L₃ ⊂ L₁ and L₁ = L₂ ∪ L₃
- B) (L₂ = L₃) ⊂ L₁
- C) L₂ ∩ L₁ = L₃
- D) L₂ ⊂ L₁ and L₃ ⊂ L₁ but L₁ ≠ L₂ ∪ L₃

**Answer (stored for end-of-test review only):** A

**Explanation:** Any palindrome has even length 2n → w = x·xᴿ with x = first half ⇒ w ∈ L₂; or odd length 2n+1 → w = x·c·xᴿ, c ∈ {a,b} ⇒ w ∈ L₃. So L₁ = L₂ ∪ L₃, both proper subsets (a ∈ L₁∖L₂, aa ∈ L₁∖L₃), and L₂ ∩ L₃ = ∅ by parity. B false (L₂ ≠ L₃), C false (L₂ ∩ L₁ = L₂ ≠ L₃), D false (L₁ = L₂ ∪ L₃).

## Q3 — MCQ — ✅ filled

**Question:** Which of the following is a regular language?

- A) L = { (ab)ⁿ aᵏ | n > k, k ≥ 0 }
- B) L = { aⁿ bˡ aᵏ | n + l + k > 5 }
- C) L = { aⁿ bˡ | |n − l| = 2 }
- D) Both (B) and (C)

**Answer (stored for end-of-test review only):** B

**Explanation:** B is a*b*a* minus the finite set {length ≤ 5} → regular. A needs unbounded comparison n > k → non-regular (pumping lemma). C needs |n−l| = 2 → non-regular (pump aⁿ). So only B; D false since C is non-regular.

## Q4 — MCQ — ✅ filled (NFA, diagram rendered)

**Question:** NFA with start q0; L₁/L₂/L₃ = language when q1/q2/q3 is final (one at a time). Which statement is true?

**Transitions:** q0: 1→{q0,q1} · q1: 0→{q2,q3} · q2: 0→{q0,q1} · q3: 0→{q1,q4}, 1→{q3,q2} · q4: 1→{q4} (q4 = dead end for acceptance)

**Options:**
- A) L₁ ⊂ L₃
- B) L₃ = L₂
- C) L₂ ⊆ L₃
- D) L₂ = L₃ and L₂, L₃ ⊆ L₁

**Visual:** `Test/q4_nfa.png` / `q4_nfa.svg`, embedded in `toc-mock-test.html`

**Answer (stored for end-of-test review only):** B

**Explanation:** State equations X2 = X1·0 + X3·1 and X3 = X1·0 + X3·1 have identical RHS ⇒ L2 = L3 (so C also holds, but B is the stronger true statement). A false: "1" ∈ L1∖L3. D false: "10" ∈ L2 but "10" ∉ L1. Verified by enumerating all strings up to length 11 against the diagram.

## Q5 — MCQ — ✅ filled (DFA → regex, diagram rendered)

**Question:** Which regular expression corresponds to the automaton? (start q0, final q3)

**DFA:** q0: 0→q1, 1→q0 · q1: 0→q2, 1→q0 · q2: 0→q0, 1→q3 · q3: 0→q2, 1→q3

**Options:**
- A) `[1 + 01 + 00[11*0*]0]* 00(11*0)* 11*`
- B) `[1 + 0[0(11*0)*0 + 1]]* 00(11*0)* 11*`
- C) `[1 + 0(00 + 1)]* 001 (1 + 01)*`
- D) All of these

**Visual:** `Test/q5_dfa.png` / `q5_dfa.svg`, embedded in `toc-mock-test.html`

**Answer (stored for end-of-test review only):** B

**Explanation:** Verified mechanically — built Thompson NFA for each regex, converted to DFA, and ran product-BFS against the given DFA: B's language is identical (no distinguishing string exists); A and C differ. Hence D is false.

## Q6 — NAT — ✅ filled

**Question:** L₁ = {wwᴿxy | w,x,y ∈ {0,1}*, |w| ≤ 3}, L₂ = {wxywᴿ | w,x,y ∈ {0,1}*}, L₃ = {wwᴿ | w ∈ {0,1}*}. How many are regular?

**Answer (stored for end-of-test review only):** 2

**Explanation:** L₁: |w|≤3 ⇒ wwᴿ from a finite set, xy ranges over all Σ* ⇒ L₁ = P·Σ* → regular. L₂: w=ε ⇒ xy = anything ⇒ L₂ = Σ* → regular. L₃ = even palindromes → non-regular. Count = **2**.

## Q7 — MCQ — ✅ filled

**Question:** L₁ = {aᵐbⁿcᵖ | m=n or n=p, m,n,p ≥ 1}, L₂ = {a²ᵐbⁿc²ᵐ | m,n ≥ 1}. Which is true? (A) L₁ CFL · (B) L₂ CFL · (C) both · (D) neither

**Answer (stored for end-of-test review only):** C

**Explanation:** L₁ = {aⁿbⁿcᵖ} ∪ {aᵐbⁿcⁿ} — union of two CFLs → CFL. L₂ is the classic aᵏbⁿcᵏ form → CFL. Both CFL.

## Q8 — MSQ — ✅ filled

**Question:** Which statements are FALSE?
- A) Every subset of a regular language is regular
- B) Complement of a DFA gives its complement language
- C) Complement of an NFA gives its complement language
- D) DPDA expressive power > finite automata but = PDA

**Answer (stored for end-of-test review only):** A,D

**Explanation:** A false (not closed under subset: {aⁿbⁿ} ⊆ a*b*). B true (flip final states of complete DFA). C true (regular closed under complement via subset construction). D false: DPDA ⊊ PDA (can't do {ww}).

## Q9 — NAT — ✅ filled

**Question:** L₁ regular, L₂ DCFL, L₃ non-regular. Statements: I. L₁ ∩ L̄₂ cannot be DCFL · II. L₁ ∩ L₃ is non-regular · III. (L₃)* can be regular. How many are true?

**Answer (stored for end-of-test review only):** 1

**Explanation:** I false — L̄₂ is DCFL and DCFL ∩ regular = DCFL, so L₁∩L̄₂ is always DCFL (can be). II false — intersection with regular can be regular (L₁ = ∅). III true — e.g. L₃ = {a,b} ∪ {aⁿbⁿ | n≥1} is non-regular but L₃* = {a,b}*. Count = **1**.

## Q10 — NAT — ✅ filled (DFA diagram rendered)

**Question:** DFA with final states q1, q2, q3. Number of states in the minimal DFA?

**DFA:** q0:0→q1,1→q4 · q1:0→q2,1→q1 · q2:0→q2,1→q3 · q3:0→q1,1→q2 · q4:0→q1,1→q5 · q5:0→q1,1→q4

**Visual:** `Test/q10_dfa.png` / `q10_dfa.svg`, embedded in `toc-mock-test.html`

**Answer (stored for end-of-test review only):** 2

**Explanation:** All final states stay in F on 0 and 1; all non-final states go to F on 0, stay in N on 1. L = strings containing ≥ one 0. Partition refinement stops at {q1,q2,q3} / {q0,q4,q5} (verified programmatically) → minimal DFA has **2** states.

## Q11 — MCQ — ✅ filled (question line was cut off in image; assumed "Which is true?")

**Languages:** L₁ = {w | #0's = #1's}, L₂ = {w | #(01)'s = #(10)'s}, L₃ = {w | starts and ends with same symbol}

**Options:** A) L₁ non-regular · B) L₃ regular, L₂ non-regular but DCFL · C) L₂ CFL, L₃ regular, L₂ ⊆ L₃ · D) L₂ and L₃ have same minimal DFA

**Answer (stored for end-of-test review only):** D (marked on sheet)

**Explanation:** #(01)=#(10) ⟺ first symbol = last symbol (|w|≥1; ε has 0=0), so L₂ = L₃, both regular (ε + 0 + 1 + 0Σ*0 + 1Σ*1) → same minimal DFA → D true. ⚠ A is also true if L₁ means {0,1}* with equal counts (non-regular CFL), and C's claims also hold (L₂=L₃ ⊆ L₃) — flagging for the end-of-set discussion since the question line was cut off.

## Q12 — MCQ — ✅ filled

**Question:** Grammar S→ABa, Aa→aA|aB|aaa, aBa→ab. Highest Chomsky type?

**Options:** A) Type 2 · B) Type 3 · C) Type 0 · D) Type 1

**Answer (stored for end-of-test review only):** C (marked agrees)

**Explanation:** LHS contains terminals (Aa, aBa) → not CF/Type 2-3. Type 1 needs |LHS|≤|RHS| everywhere, but aBa→ab has 3>2 → not Type 1. So Type 0 (unrestricted).

## Q13 — MCQ — ✅ filled

**Question:** TRUE about regex `1(01)*0` over {0,1}? (A) min DFA states = 5 · (B) accepts all even-length strings · (C) generates all equal-0/1 strings · (D) strings always start with 1 and end with 0

**Answer (stored for end-of-test review only):** D (marked agrees)

**Explanation:** L = 1(01)*0 ⇒ starts with 1, ends with 0 → D. A false: minimal DFA = 4 states (verified via Thompson + minimization). B false: accepted strings are even-length but not all even strings ("00" not in L). C false ("11" has equal counts, not in L).

## Q14 — MCQ — ✅ filled

**Question:** Regex for "every 'a' immediately followed by at least one 'b'" over {a,b}.

**Answer (stored for end-of-test review only):** C — `(b + ab)*` (marked agrees)

**Explanation:** Blocks are 'b' and 'ab' only. A forces trailing "ab"; B can generate "a"; D can generate "aab".

## Q15 — MSQ — ✅ filled

**Question:** CFG S→aSb|B, B→bBa|A, A→aA|bA|ε — which regex(es) represent L(G)?

**Answer (stored for end-of-test review only):** C,D (both marked)

**Explanation:** L = aⁿbᵐ(a+b)*aᵐbⁿ; with n=m=0 it covers (a+b)*, and L ⊆ (a+b)* ⇒ L = (a+b)* → C. D with n=m=0 also = (a+b)* → D. A misses ε, B misses "a".

## Q16 — MCQ — ✅ filled

**Question:** L₁={aⁱbʲcᵏ | i=j+k, 0≤j≤41, 0≤k≤56}, L₂={aⁱbʲ | i≥41, j>45}. Which is true?

**Answer (stored for end-of-test review only):** D — both accepted by DFA (marked agrees)

**Explanation:** L₁ is finite (42×57 pairs, each one string) ⇒ regular. L₂ = lower-bounded a⁺b⁺ ⇒ regular. A false: L₁∩L₂ = ∅ (needs i=j≤41 but i≥41, j>45). B false: L*−L ≠ complement. C false: L₁ is regular.

## Q17 — MCQ — ✅ filled (ε-NFA table rendered as HTML table)

**Question:** ε-NFA (table in question): start {q0}, final {q2}. Language?

**Answer (stored for end-of-test review only):** D — `0*(11* + 1) [11*]*` (marked agrees)

**Explanation:** Subset DFA gives L = 0*1⁺ (q4 unreachable). Verified by enumeration to len 10 against the ε-NFA: only D matches. A generates ε; B and C generate "10" — none accepted.

---

## TODO
- [x] Generate `Test/toc-mock-test.html` in the same style as `gate-mock-test.html`, TOC-only
- [x] All 17 TOC questions added (Q1–Q17)
- [ ] End-of-set answer review (marked vs verified) — see table below

## Answer review — sheet-marked vs verified

| Q | Type | Marked on sheet | Verified | Match? |
|---|------|-----------------|----------|--------|
| 1 | MCQ | — | C | — |
| 2 | MCQ | A | A | ✅ |
| 3 | MCQ | B | B | ✅ |
| 4 | MCQ | B | B (C also technically true, weaker) | ✅ |
| 5 | MCQ | B | B (product-BFS: no distinguishing string) | ✅ |
| 6 | NAT | — | 2 | — |
| 7 | MCQ | C | C | ✅ |
| 8 | MSQ | A,D | A,D | ✅ |
| 9 | NAT | — | 1 | — |
| 10 | NAT | — | 2 (partition refinement) | — |
| 11 | MCQ | D | D, but A/C arguably also true (question line cut off) | ⚠ discuss |
| 12 | MCQ | C | C | ✅ |
| 13 | MCQ | D | D (min DFA = 4, not 5) | ✅ |
| 14 | MCQ | C | C | ✅ |
| 15 | MSQ | C,D | C,D | ✅ |
| 16 | MCQ | D | D | ✅ |
| 17 | MCQ | D | D (enumeration-verified) | ✅ |

## Live HTML workflow
- Questions live in `Test/toc-questions.json` (Q1 already in).
- Rebuild the test page: `python3 Test/build_toc_mock.py` → writes `Test/toc-mock-test.html`.
- Open `Test/toc-mock-test.html` in a browser to check rendering.
- To add a question: paste it here → appended to the JSON → rebuild → refresh browser.
