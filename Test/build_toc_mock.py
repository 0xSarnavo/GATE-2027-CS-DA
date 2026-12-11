#!/usr/bin/env python3
"""Build Test/toc-mock-test.html from gate-mock-test.html + Test/toc-questions.json.

Usage: python3 Test/build_toc_mock.py
Appends/updates questions by editing toc-questions.json, then re-run this script.
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "gate-mock-test.html"
QUESTIONS_JSON = ROOT / "Test" / "toc-questions.json"
OUT = ROOT / "Test" / "toc-mock-test.html"

DURATION_MIN = 30  # 17 TOC questions -> 30 min


def main() -> None:
    html = SRC.read_text(encoding="utf-8")
    questions = json.loads(QUESTIONS_JSON.read_text(encoding="utf-8"))

    # Strip helper fields not used by the template; keep template fields only.
    tpl_questions = [
        {k: q[k] for k in ("number", "type", "html", "options", "visual", "notice") if k in q}
        for q in questions
    ]
    answer_key = [q.get("answer", "") for q in questions]

    html = re.sub(
        r"const questions = \[.*?\];",
        "const questions = " + json.dumps(tpl_questions, ensure_ascii=False) + ";",
        html,
        count=1,
        flags=re.DOTALL,
    )
    html = re.sub(
        r"const answerKey = \[.*?\];",
        "const answerKey = " + json.dumps(answer_key, ensure_ascii=False) + ";",
        html,
        count=1,
        flags=re.DOTALL,
    )
    html = html.replace("<title>GATE Mock Test</title>", "<title>GATE TOC Mock Test</title>")
    html = html.replace(
        '<div class="test-name">GATE Mock Test</div>',
        '<div class="test-name">GATE TOC Mock (17 Qs)</div>',
    )
    html = html.replace("<h2>GATE Mock Test</h2>", "<h2>GATE TOC Mock Test</h2>")
    html = html.replace(
        "const storageKey = 'gate-mock-test-real-questions-v2';",
        "const storageKey = 'toc-mock-test-v1';",
    )
    html = re.sub(
        r"const duration = \([^)]*\) \* 60 \* 1000;",
        f"const duration = {DURATION_MIN} * 60 * 1000;",
        html,
        count=1,
    )
    html = html.replace(
        "questions from the supplied archive: multiple choice, multiple select, and numeric answer.",
        "TOC (Theory of Computation) questions.",
    )
    # Diagrams are authored at ~1000px wide; let them render near full size.
    html = html.replace("width: min(100%, 560px)", "width: min(100%, 1000px)")

    OUT.write_text(html, encoding="utf-8")

    # Validate: the emitted questions array must parse back as JSON (allow raw
    # control chars inside strings, then verify the source file strictly).
    m = re.search(r"const questions = (\[.*?\]);", html, flags=re.DOTALL)
    parsed = json.loads(m.group(1), strict=False)
    json.loads(QUESTIONS_JSON.read_text(encoding="utf-8"))  # strict source check
    assert len(parsed) == len(questions), "question count mismatch"
    print(f"OK: wrote {OUT} with {len(parsed)} question(s); answers={answer_key}")


if __name__ == "__main__":
    main()
