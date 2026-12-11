#!/usr/bin/env python3
"""Build papers-html/<year>.html for GATE CS previous-year papers (2017-2026).

Usage (from repo root):
    python3 papers-html/build_year_html.py 2017 2018 ...   # build these years + index
    python3 papers-html/build_year_html.py --all             # all 10 years + index

Source: app/data/questions/<year>-CS*.json (produced by app/tools/extract_papers.py)
Template: gate-mock-test.html (same engine as Test/toc-mock-test.html).
Output: papers-html/<year>.html, one self-contained test page per year
        (2021/2024-2026 have two sessions -> both in the same year page),
        plus papers-html/index.html linking all years.
GA (aptitude) Q1-10 is part of every paper, so it is included and tagged,
no separate aptitude file is needed.
"""
import html as htmllib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTDIR = ROOT / "papers-html"
SRC = ROOT / "gate-mock-test.html"
QDIR = ROOT / "app" / "data" / "questions"
IMG = ROOT / "app" / "data" / "img"
YEARS = list(range(2017, 2027))


def esc(t):
    return htmllib.escape(t or "", quote=False)


def text_to_html(t):
    """Plain extracted text -> HTML paragraphs/line breaks (fully escaped)."""
    t = (t or "").strip()
    if not t:
        return "<p>(no text extracted — see the scanned image)</p>"
    paras = re.split(r"\n\s*\n", t)
    out = []
    for p in paras:
        p = re.sub(r"[ \t]+", " ", p).strip()
        out.append("<p>" + esc(p).replace("\n", "<br>") + "</p>")
    return "".join(out)


def resolve_image(ref):
    """JSON says img/x.png but files on disk are .webp — map to the real file."""
    if not ref:
        return None
    name = ref.split("/")[-1]
    for ext in (".png", ".webp", ".jpg"):
        if (IMG / (name[:-4] + ext)).exists():
            return name[:-4] + ext
    return None


def answer_key_string(q):
    a = q.get("answer")
    t = q.get("q_type")
    if a is None:
        return ""
    if a == "MTA":
        return "MTA"
    if isinstance(a, list):          # MSQ all-of, or MCQ any-of (OR)
        return ",".join(sorted(a))
    if isinstance(a, dict):          # NAT range(s)
        return "; ".join(f"{lo} to {hi}" for lo, hi in a.get("ranges", []))
    return str(a)                    # single letter


def collect_year(year):
    files = sorted(QDIR.glob(f"{year}-CS*.json"))
    if not files:
        raise SystemExit(f"no question JSONs for {year}")
    questions, answer_key = [], []
    n = 0
    for f in files:
        for q in json.loads(f.read_text(encoding="utf-8")):
            n += 1
            questions.append(question_obj(q, n))
            answer_key.append(answer_key_string(q))
    return questions, answer_key, len(files)


def all_paper_ids():
    return sorted(p.stem for p in QDIR.glob("*-CS*.json"))


def load_tags():
    """question id -> root subject id, from app/data/tags/<paper>.json."""
    tags = {}
    for f in sorted((ROOT / "app" / "data" / "tags").glob("*-CS*.json")):
        for r in json.loads(f.read_text(encoding="utf-8")):
            ids = r.get("topic_ids") or []
            if ids:
                tags[r["id"]] = ids[0].split(".")[0]
    return tags


def subject_names():
    out = {}
    for t in json.loads((ROOT / "app" / "seed" / "topics.json").read_text(encoding="utf-8")):
        out[t["id"]] = t["name"]
    return out


def question_obj(q, n, subject=None):
    year = q.get("exam_year")
    sess = q.get("session") or "CS"
    sect = q.get("section") or ("GA" if q["q_no"] <= 10 else "subject")
    subj = f'{subject} · ' if subject else ""
    meta = (f'<div style="margin:0 0 14px;color:#687488;font-size:13px;font-weight:600;'
            f'letter-spacing:.05em;text-transform:uppercase">'
            f'{subj}GATE {year} {esc(sess)} · Paper Q.{q["q_no"]} · {q["q_type"]} · '
            f'{q["marks"]:g} mark{"s" if q["marks"] != 1 else ""} · '
            f'{"General Aptitude" if sect == "GA" else "CS subject"}</div>')
    qhtml = meta + text_to_html(q.get("text"))
    opts = []
    if q["q_type"] in ("MCQ", "MSQ"):
        opts = ["<p>" + esc(o).replace("\n", "<br>") + "</p>" for o in (q.get("options") or [])]
    visual = ""
    img = resolve_image(q.get("image"))
    if img:
        visual = (f'<img src="../app/data/img/{img}" '
                  f'alt="Scan of Q.{q["q_no"]} from the GATE {year} {esc(sess)} paper">')
    notice_parts = []
    if q.get("needs_review"):
        notice_parts.append("review: " + "; ".join(q.get("review_reasons") or []))
    if q.get("answer") is None:
        notice_parts.append("official answer not parsed from the key — check the scan")
    if q.get("answer") == "MTA":
        notice_parts.append("official key: marks to all (question dropped)")
    return dict(number=n, type=q["q_type"], section=sect,
                html=qhtml, options=opts, visual=visual,
                notice="; ".join(notice_parts))


def write_page(out_name, title, subtitle, intro, storage, duration_min, questions, answer_key):
    page = SRC.read_text(encoding="utf-8")
    page = re.sub(r"const questions = \[.*?\];",
                  lambda m: "const questions = " + json.dumps(questions, ensure_ascii=False) + ";",
                  page, count=1, flags=re.DOTALL)
    page = re.sub(r"const answerKey = \[.*?\];",
                  lambda m: "const answerKey = " + json.dumps(answer_key, ensure_ascii=False) + ";",
                  page, count=1, flags=re.DOTALL)
    page = page.replace("<title>GATE Mock Test</title>", f"<title>{esc(title)}</title>")
    page = page.replace('<div class="test-name">GATE Mock Test</div>',
                        f'<div class="test-name">{esc(subtitle)}</div>')
    page = page.replace("<h2>GATE Mock Test</h2>", f"<h2>{esc(title)}</h2>")
    page = page.replace("const storageKey = 'gate-mock-test-real-questions-v2';",
                        f"const storageKey = '{storage}';")
    page = re.sub(r"const duration = \([^)]*\) \* 60 \* 1000;",
                  f"const duration = {duration_min} * 60 * 1000;", page, count=1)
    page = page.replace(
        "questions from the supplied archive: multiple choice, multiple select, and numeric answer.",
        intro)
    # wider diagrams (scans are ~1000px)
    page = page.replace("width: min(100%, 560px)", "width: min(100%, 1000px)")
    # section tag in the eyebrow
    page = page.replace(
        "      $('topic').textContent = q.type === 'MSQ' ? 'Multiple select · Choose all that apply' : q.type === 'NAT' ? 'Numeric answer' : 'Multiple choice · Choose one';",
        "      $('topic').textContent = (q.section === 'GA' ? 'General Aptitude · ' : 'CS subject · ') + (q.type === 'MSQ' ? 'Multiple select · Choose all that apply' : q.type === 'NAT' ? 'Numeric answer' : 'Multiple choice · Choose one');")
    # grading: NAT ranges ("a to b"), MTA, MCQ any-of ("C,D")
    page = page.replace(
        "      if (questions[index].type === 'NAT') return Math.abs(Number(answer) - Number(key)) <= 1e-6 * Math.max(1, Math.abs(Number(key)));",
        "      if (key === 'MTA') return true;\n"
        "      if (questions[index].type === 'NAT') { const rs = String(key).split(';').map(s => s.trim().match(/^(-?[\\d.]+)\\s*to\\s*(-?[\\d.]+)$/)).filter(Boolean); if (rs.length) { const v = Number(answer); return rs.some(m => v >= +m[1] && v <= +m[2]); } return Math.abs(Number(answer) - Number(key)) <= 1e-6 * Math.max(1, Math.abs(Number(key))); }")
    page = page.replace(
        "      return correctLetters(answerLetters(answer)) === correctLetters(key);",
        "      if (questions[index].type === 'MCQ' && String(key).includes(',')) return String(key).split(',').map(s => s.trim()).includes(answerLetters(answer));\n"
        "      return correctLetters(answerLetters(answer)) === correctLetters(key);")

    out = OUTDIR / out_name
    OUTDIR.mkdir(exist_ok=True)
    out.write_text(page, encoding="utf-8")

    # ---- validate ----
    dec = json.JSONDecoder()
    m = re.search(r"const questions = ", page)
    parsed, _ = dec.raw_decode(page[m.end():])
    mk = re.search(r"const answerKey = ", page)
    keys, _ = dec.raw_decode(page[mk.end():])
    n = len(questions)
    assert len(parsed) == n and len(keys) == n, f"{out_name}: count mismatch {len(parsed)}/{n}"
    for q in parsed:
        for srcm in re.finditer(r'src="([^"]+)"', q["visual"]):
            p = (OUTDIR / srcm.group(1)).resolve()
            assert p.exists(), f"{out_name}: missing image {p}"
    assert storage in page
    print(f"OK {out.name}: {n} questions, "
          f"{sum(1 for q in parsed if q['visual'])} with scans, answers={sum(1 for k in keys if k)}")


def build_paper(pid):
    """One HTML per official paper: exactly 65 questions / 100 marks, 3 h."""
    qs = json.loads((QDIR / f"{pid}.json").read_text(encoding="utf-8"))
    questions = [question_obj(q, i + 1) for i, q in enumerate(qs)]
    answer_key = [answer_key_string(q) for q in qs]
    year, sess = qs[0]["exam_year"], qs[0].get("session") or "CS"
    write_page(
        f"{pid}.html",
        f"GATE {pid} Paper",
        f"GATE {year} {sess} · 65 Q · 100 marks",
        f"official GATE {year} {sess} paper — 65 questions, 100 marks, 3 hours. "
        "General Aptitude is Q1-10 (15 marks: five 1-mark, five 2-mark); CS subject is Q11-65 (85 marks).",
        f"gate-{pid.lower()}-paper-v1",
        180,
        questions, answer_key)


def build_combined():
    questions, answer_key = [], []
    npapers = 0
    for y in YEARS:
        qs, ks, nfiles = collect_year(y)
        questions.extend(qs)
        answer_key.extend(ks)
        npapers += nfiles
    write_page(
        "all-years.html",
        "GATE CS All Papers 2017-2026",
        "GATE CS 2017-2026 · all 15 papers",
        f"all {npapers} official GATE CS papers 2017-2026 back to back ({len(questions)} questions, "
        "each paper's General Aptitude Q1-10 included), multiple choice, multiple select, and numeric answer.",
        "gate-cs-all-years-paper-v1",
        180 * npapers,
        questions, answer_key)


def build_subjects():
    """One HTML with all CS questions grouped by subject (GA first, then by total marks desc)."""
    tags = load_tags()
    names = subject_names()
    allq = []
    for pid in all_paper_ids():
        allq.extend(json.loads((QDIR / f"{pid}.json").read_text(encoding="utf-8")))
    marks_by_subj = {}
    for q in allq:
        s = tags.get(q["id"], "ga" if q.get("section") == "GA" else "other")
        marks_by_subj[s] = marks_by_subj.get(s, 0) + q["marks"]
    order = sorted(marks_by_subj, key=lambda s: -(marks_by_subj[s] if s != "ga" else 1e9))
    allq.sort(key=lambda q: (order.index(tags.get(q["id"], "ga" if q.get("section") == "GA" else "other")),
                             q.get("exam_year", 0), q.get("q_no", 0)))
    questions = [question_obj(q, i + 1, subject=names.get(tags.get(q["id"], ""), tags.get(q["id"], "GA")).upper())
                 for i, q in enumerate(allq)]
    answer_key = [answer_key_string(q) for q in allq]
    write_page(
        "subjects.html",
        "GATE CS All Questions by Subject",
        "GATE CS 2017-2026 · grouped by subject",
        f"all {len(allq)} official GATE CS questions grouped by subject "
        f"({', '.join(f'{names.get(s, s)} {marks_by_subj[s]:.0f}m' for s in order)}), 3h per 15 papers.",
        "gate-cs-subjects-v1",
        180 * len(all_paper_ids()),
        questions, answer_key)


def build_index():
    rows = []   # (year, [(pid, nq, nimg)])
    for pid in all_paper_ids():
        qs = json.loads((QDIR / f"{pid}.json").read_text(encoding="utf-8"))
        rows.append((qs[0]["exam_year"], pid, len(qs), sum(1 for q in qs if q.get("image"))))
    by_year = {}
    for y, pid, nq, nimg in rows:
        by_year.setdefault(y, []).append((pid, nq, nimg))
    cards = []
    if (OUTDIR / "all-years.html").exists():
        cards.append('    <a class="card" href="all-years.html" style="border-color:#07826e">'
                     f'<strong>All 15 papers in one mock</strong><span>2017-2026 back to back · 975 questions · 45h</span></a>')
    if (OUTDIR / "subjects.html").exists():
        cards.append('    <a class="card" href="subjects.html" style="border-color:#07826e">'
                     f'<strong>All questions by subject</strong><span>975 questions grouped GA → DM → core CS → maths</span></a>')
    for y in sorted(by_year):
        for pid, nq, nimg in by_year[y]:
            cards.append(f'    <a class="card" href="{pid}.html"><strong>GATE {pid}</strong>'
                         f'<span>65 questions · 100 marks · {nimg} scans · 3h · GA Q1-10 separate</span></a>')
    page = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GATE CS Previous-Year Papers 2017-2026</title>
  <style>
    :root {{ font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #17233b; background: #f6f7f8; }}
    body {{ margin: 0; }}
    .shell {{ max-width: 860px; margin: auto; padding: 40px 24px; }}
    h1 {{ font-size: 30px; letter-spacing: -.04em; margin: 0 0 6px; }}
    .muted {{ color: #687488; margin: 0 0 28px; }}
    .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 14px; }}
    .card {{ background: #fff; border: 1px solid #dce1e5; border-radius: 14px; padding: 18px 20px;
             text-decoration: none; color: inherit; box-shadow: 0 4px 20px #17233b08; display: flex; flex-direction: column; gap: 6px; }}
    .card:hover {{ border-color: #07826e; }}
    .card strong {{ font-size: 19px; }}
    .card span {{ color: #687488; font-size: 13px; }}
  </style>
</head>
<body>
  <div class="shell">
    <h1>GATE CS previous-year papers</h1>
    <p class="muted">15 papers, 2017-2026 (2017, 2021, 2024-2026 had two sessions: CS1 + CS2). Each paper is exactly 65 questions / 100 marks / 3 hours: General Aptitude Q1-10 (15 marks) then 55 CS subject questions (85 marks), with official answer keys. Two-session years are two separate papers, not one 130-question paper.</p>
    <div class="grid">
{cards}
    </div>
  </div>
</body>
</html>
"""
    (OUTDIR / "index.html").write_text(page, encoding="utf-8")
    print(f"OK {OUTDIR / 'index.html'}: {len(rows)} papers across {len(by_year)} years")


def main(argv):
    if "--all" in argv:
        for pid in all_paper_ids():
            build_paper(pid)
        build_subjects()
        build_combined()
        # remove the old merged year pages (130-Q two-session years)
        for y in YEARS:
            old = OUTDIR / f"{y}.html"
            if old.exists():
                old.unlink()
        build_index()
        return
    for a in argv:
        if a.startswith("--"):
            continue
        if re.fullmatch(r"\d{4}-CS\d?", a):
            build_paper(a)
        else:
            raise SystemExit(f"usage: build_year_html.py --all | 2024-CS1 [2025-CS2 ...]  (got {a!r})")
    build_index()


if __name__ == "__main__":
    main(sys.argv[1:])
