#!/usr/bin/env python3
"""Find duplicate / near-duplicate questions in the CS bank, subject-wise.

Sources: app/data/questions/*-CS*.json (official papers 2017-2026),
         app/data/external/pre2017/*.json (2000-2016 CS),
         app/data/external/question-bank/cs.json (external bank CS bank)
Subject comes from app/data/tags/*-CS*.json when available, else external bank subject/topic.

Usage: python3 app/tools/find_duplicates.py
Writes: reports/cs-duplicates.md + reports/cs-duplicates.json
"""
import json
import re
import glob
import unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "reports"

MATH_MAP = {"𝑥": "x", "𝑦": "y", "𝑧": "z", "𝑓": "f", "𝑔": "g", "𝑎": "a", "𝑏": "b", "𝑐": "c", "𝑑": "d",
            "𝑛": "n", "𝑚": "m", "𝑘": "k", "𝑖": "i", "𝑗": "j", "𝑝": "p", "𝑞": "q", "𝑟": "r", "𝑠": "s", "𝑡": "t",
            "ℝ": "R", "≤": "<=", "≥": ">=", "≠": "!=", "→": "->", "∞": "inf", "×": "*", "·": "*", "−": "-",
            "∈": "in", "∉": "notin", "∪": "cup", "∩": "cap", "⊂": "subset", "∀": "forall", "∃": "exists",
            "∧": "and", "∨": "or", "¬": "not", "∴": "therefore", "∝": "prop", "∠": "angle", "°": "deg",
            "α": "alpha", "β": "beta", "γ": "gamma", "δ": "delta", "θ": "theta", "λ": "lambda", "μ": "mu",
            "π": "pi", "σ": "sigma", "Σ": "sum", "∏": "prod", "√": "sqrt", "∂": "partial", "∇": "nabla",
            "∅": "emptyset", "∼": "~", "≡": "==="}


def norm(text):
    t = unicodedata.normalize("NFKC", text or "")
    for k, v in MATH_MAP.items():
        t = t.replace(k, f" {v} ")
    t = t.lower()
    t = re.sub(r"[^a-z0-9]+", " ", t)
    return re.sub(r"\s+", " ", t).strip()


GATELOOP_SUBJECT_TO_ROOT = {
    "general aptitude": "ga", "engineering mathematics": "math", "programming & data structures": "ds",
    "theory of computation (toc)": "toc", "computer organization & architecture (coa)": "coa",
    "algorithms": "algo", "operating systems": "os", "computer networks": "net",
    "database management systems (dbms)": "db", "digital logic": "dl", "compiler design": "cd",
    "software engineering": "se",
}


def load_all():
    qs = {}
    for f in sorted(glob.glob(str(ROOT / "app/data/questions/*-CS*.json"))):
        for q in json.loads(Path(f).read_text(encoding="utf-8")):
            q["_src"] = "official"
            qs[q["id"]] = q
    for f in sorted(glob.glob(str(ROOT / "app/data/external/pre2017/*-CS*.json"))):
        for q in json.loads(Path(f).read_text(encoding="utf-8")):
            q["_src"] = "pre2017"
            qs[q["id"]] = q
    f = ROOT / "app/data/external/question-bank/cs.json"
    gl = {}
    if f.exists():
        for q in json.loads(f.read_text(encoding="utf-8")):
            q = {**q, "id": "ext-" + q["id"], "_src": "external bank"}
            qs[q["id"]] = q
            gl[q["id"][9:]] = q   # strip 'ext-' -> 'cs-2015-s1-q12'
    # pre2017 ids look like '2015-CS1-q12' -> external bank 'cs-2015-s1-q12': inherit subject via id match
    for q in qs.values():
        if q["_src"] == "pre2017":
            m = re.match(r"^(\d{4})-CS(\d)-q(\d+)$", q["id"])
            if m:
                g = gl.get(f"cs-{m.group(1)}-s{m.group(2)}-q{m.group(3)}")
                if g:
                    q["subject"] = g.get("subject")
    tags = {}
    for f in sorted(glob.glob(str(ROOT / "app/data/tags/*-CS*.json"))):
        for r in json.loads(Path(f).read_text(encoding="utf-8")):
            if r.get("topic_ids"):
                tags[r["id"]] = r["topic_ids"][0].split(".")[0]
    return qs, tags


def subject_of(q, tags):
    t = tags.get(q["id"])
    if t:
        return t
    s = (q.get("subject") or "").lower()
    return GATELOOP_SUBJECT_TO_ROOT.get(s, s or "?")


def main():
    qs, tags = load_all()
    print(f"loaded {len(qs)} CS questions")
    by_sig = defaultdict(list)
    for q in qs.values():
        by_sig[norm(q.get("text"))].append(q)
    exact = {s: g for s, g in by_sig.items() if len(g) > 1 and len(s) > 30}

    # near-duplicates: quick pass with difflib on normalized text
    items = [(q, norm(q.get("text"))) for q in qs.values() if len(norm(q.get("text"))) > 30]
    near = []
    for i in range(len(items)):
        q1, s1 = items[i]
        for j in range(i + 1, len(items)):
            q2, s2 = items[j]
            if abs(len(s1) - len(s2)) > 0.15 * max(len(s1), len(s2)):
                continue
            if SequenceMatcher(None, s1, s2).quick_ratio() < 0.9:
                continue
            r = SequenceMatcher(None, s1, s2).ratio()
            if r >= 0.93:
                near.append((round(r, 3), q1, q2))
    seen = set()
    groups = []
    for r, q1, q2 in sorted(near, key=lambda x: -x[0]):
        key = tuple(sorted([q1["id"], q2["id"]]))
        if key in seen:
            continue
        seen.add(key)
        groups.append({"similarity": r, "a": q1["id"], "b": q2["id"], "src": f"{q1['_src']}~{q2['_src']}",
                       "years": sorted({q1.get("exam_year"), q2.get("exam_year")}),
                       "subject": subject_of(q1, tags) if subject_of(q1, tags) == subject_of(q2, tags) else f"{subject_of(q1, tags)}/{subject_of(q2, tags)}"})

    # subject-wise stats, split official-only vs involving external sources
    subj_pairs = Counter(); subj_pairs_official = Counter()
    subj_q = set()
    for g in groups:
        subj_pairs[g["subject"]] += 1
        if g["src"] == "official~official":
            subj_pairs_official[g["subject"]] += 1
        subj_q.add((g["a"], g["subject"])); subj_q.add((g["b"], g["subject"]))
    subj_total = Counter(subject_of(q, tags) for q in qs.values())
    subj_dup_count = Counter(s for _, s in subj_q)

    OUT.mkdir(exist_ok=True)
    lines = ["# CS duplicate questions (subject-wise)", "",
             f"Sources: official 2017-2026, pre2017 (2000-2016), external bank CS — {len(qs)} questions total.",
             f"Exact normalized duplicate groups: {len(exact)} ({sum(len(g) for g in exact.values())} questions).",
             f"Near-duplicate pairs (similarity >= 0.93, normalized text): {len(groups)}", "",
             "| subject | total Q | Q in a dup pair | dup pairs | pairs within official papers only |",
             "|---|---|---|---|---|"]
    for s, n in subj_total.most_common():
        lines.append(f"| {s} | {n} | {subj_dup_count.get(s, 0)} | {subj_pairs.get(s, 0)} | {subj_pairs_official.get(s, 0)} |")
    lines += ["", "## Top duplicate pairs (official papers = what repeats year to year)", ""]
    off = [g for g in groups if g["src"] == "official~official"]
    for g in off[:80]:
        lines.append(f"- {g['similarity']} · {g['a']} ({g['years'][0]}) ↔ {g['b']} ({g['years'][-1]}) · {g['subject']}")
    (OUT / "cs-duplicates.md").write_text("\n".join(lines), encoding="utf-8")
    (OUT / "cs-duplicates.json").write_text(json.dumps({
        "total_questions": len(qs), "exact_groups": len(exact),
        "near_pairs": groups, "official_only_pairs": off}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"exact groups: {len(exact)} ({sum(len(g) for g in exact.values())} questions)")
    print(f"near pairs: {len(groups)} (official-only: {len(off)})")
    print("subject-wise (all / official-only):")
    for s, n in subj_total.most_common():
        if subj_pairs.get(s):
            print(f"  {s:6} total={n:4} pairs={subj_pairs[s]:4} official-only={subj_pairs_official.get(s, 0):4}")
    print(f"wrote {OUT/'cs-duplicates.md'} and .json")


if __name__ == "__main__":
    main()
