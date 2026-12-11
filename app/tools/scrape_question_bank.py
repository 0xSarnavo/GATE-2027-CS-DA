#!/usr/bin/env python3
"""Scrape an external public question bank (REST) into app/data/external/question-bank/.

Reads QUESTION_BANK_REST_URL / QUESTION_BANK_KEY from the environment.
Usage: QUESTION_BANK_REST_URL=... QUESTION_BANK_KEY=... python3 app/tools/scrape_question_bank.py [--force] [--exam CS]
Outputs: questions-raw.json + per-exam normalized files + README.md (app question schema).
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

# Point these at any public question-bank REST endpoint (env, never committed):
#   QUESTION_BANK_REST_URL = "https://<host>/rest/v1"
#   QUESTION_BANK_KEY      = "<publishable key>"
import os
HOST = os.environ.get("QUESTION_BANK_REST_URL", "").rstrip("/")
KEY = os.environ.get("QUESTION_BANK_KEY", "")
PAGE = 1000
OUT = Path(__file__).resolve().parents[2] / "app" / "data" / "external" / "question-bank"
RAW = OUT / "questions-raw.json"


def fetch(url):
    req = urllib.request.Request(url, headers={
        "apikey": KEY, "Authorization": f"Bearer {KEY}",
        "Accept": "application/json", "User-Agent": "question-bank-personal-study-scraper/1.0",
    })
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def rest(path, prefer=None):
    url = f"{HOST}/rest/v1/{path}"
    req = urllib.request.Request(url, headers={
        "apikey": KEY, "Authorization": f"Bearer {KEY}",
        "Accept": "application/json", "User-Agent": "question-bank-personal-study-scraper/1.0",
        **({"Prefer": prefer} if prefer else {}),
    })
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.headers, r.read()


def download_all():
    OUT.mkdir(parents=True, exist_ok=True)
    if RAW.exists() and "--force" not in sys.argv:
        print(f"raw dump exists ({RAW.stat().st_size/1e6:.1f} MB), skipping download (--force to redo)")
        return json.loads(RAW.read_text(encoding="utf-8"))
    _, body = rest("questions?select=id", "count=exact")
    # content-range header carries the total; re-request to read it
    h, _ = rest("questions?select=id&limit=0", "count=exact")
    total = int(re.search(r"/(\d+)", h.get("Content-Range", "0/0")).group(1))
    print(f"total questions on the external question bank: {total}")
    rows = []
    for off in range(0, total, PAGE):
        _, body = rest(f"questions?select=*&order=year.desc,id.asc&offset={off}&limit={PAGE}")
        chunk = json.loads(body)
        rows.extend(chunk)
        print(f"  {len(rows)}/{total}", flush=True)
        time.sleep(0.3)   # be polite
    RAW.write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {RAW} ({len(rows)} rows)")
    return rows


def norm(r):
    """question-bank row -> app question schema (like app/data/questions/*.json)."""
    m = re.match(r"^([a-z]+)-(\d{4})(?:-(s\d+))?-q(\d+)$", r["id"], re.I)
    exam = (m.group(1).upper() if m else r.get("exam", "XX"))
    year = int(m.group(2)) if m else r.get("year")
    sess = (m.group(3) or "").lstrip("-").upper() or exam
    qno = int(m.group(4)) if m else 0
    opts = [o.get("text", "") for o in (r.get("options") or [])]
    typ = (r.get("question_type") or "MCQ").upper()
    if typ not in ("MCQ", "MSQ", "NAT"):
        typ = "MCQ" if opts else "NAT"
    ans = r.get("answer")
    if isinstance(ans, list):
        ans = ",".join(str(a) for a in ans)
    section = "GA" if (r.get("subject") or "").lower().startswith("general aptitude") else "subject"
    q = dict(
        id=r["id"], exam_year=year, paper=exam, session=sess, q_no=qno, section=section,
        q_type=typ, marks=float(r.get("marks") or 1), negative_marks=round(float(r.get("marks") or 1) / 3, 4) if typ == "MCQ" else 0,
        text=r.get("question_text") or "", options=opts if typ != "NAT" else [],
        answer=str(ans) if ans not in (None, "") else None,
        answer_mode="range" if r.get("answer_tolerance") else ("all_of" if typ == "MSQ" else "single" if ans else None),
        answer_tolerance=r.get("answer_tolerance"),
        difficulty=r.get("difficulty"), subject=r.get("subject"), topic=r.get("topic"), subtopic=r.get("subtopic"),
        tags=r.get("tags") or [], source_url=r.get("source") or "the external question bank",
        needs_review=False, review_reasons=[], source_pdf=None, source_pages=[],
        answer_source="the external question bank (community-curated)", text_quality="clean",
        scraped_from="the external question bank",
    )
    return q


def main():
    rows = download_all()
    only = None
    if "--exam" in sys.argv:
        only = sys.argv[sys.argv.index("--exam") + 1].upper()
    exams = sorted({(r.get("exam") or "XX").upper() for r in rows})
    if only:
        exams = [e for e in exams if e == only]
    for ex in exams:
        sub = [norm(r) for r in rows if (r.get("exam") or "XX").upper() == ex]
        sub.sort(key=lambda q: (q["exam_year"] or 0, q["q_no"]))
        p = OUT / f"{ex.lower()}.json"
        p.write_text(json.dumps(sub, ensure_ascii=False, indent=1), encoding="utf-8")
        ga = sum(1 for q in sub if q["section"] == "GA")
        print(f"{p.name}: {len(sub)} questions ({ga} GA), years {sub[0]['exam_year']}-{sub[-1]['exam_year']}")
    (OUT / "README.md").write_text(
        "# the external question bank (GateLoop) scrape\n\n"
        f"Fetched {time.strftime('%Y-%m-%d')} from the public Supabase REST endpoint that the external question bank's own\n"
        "frontend uses (`/rest/v1/questions`, publishable anon key from the site's client JS).\n"
        "questions-raw.json = raw dump; <exam>.json = normalized to the app question schema\n"
        "(same shape as app/data/questions/*.json) for later import into the app bank.\n"
        "Subject/topic/subtopic kept as fields + tags. Answers are question-bank's curated answers,\n"
        "not official IIT keys. Personal study use only; respect the external question bank terms.\n",
        encoding="utf-8")


if __name__ == "__main__":
    main()
