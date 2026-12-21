"""Run the AI twin evals end to end and print a scorecard.

Usage: uv run python evals/run.py [--site http://localhost:3000] [--only id1,id2] [--min-pass 0.85]
Exit code 1 when the pass rate is below --min-pass (useful before deploying prompt/model changes).
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
import urllib.request
from pathlib import Path

import yaml

CASES = Path(__file__).with_name("cases.yaml")


def ask(site: str, question: str) -> dict:
    body = {"messages": [{"id": "u1", "role": "user", "parts": [{"type": "text", "text": question}]}]}
    req = urllib.request.Request(
        f"{site.rstrip('/')}/api/ai/chat",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "X-Forwarded-For": "eval-runner"},
    )
    start, first, text, sources, error = time.monotonic(), None, "", [], None
    with urllib.request.urlopen(req, timeout=180) as res:
        for raw in res:
            line = raw.decode("utf-8")
            if not line.startswith("data: {"):
                continue
            part = json.loads(line[6:])
            if part["type"] == "text-delta":
                first = first or time.monotonic() - start
                text += part["delta"]
            elif part["type"] == "source-url":
                sources.append(part.get("title") or "")
            elif part["type"] == "error":
                error = part.get("errorText")
    return {"text": text, "sources": sources, "first_s": first, "total_s": time.monotonic() - start, "error": error}


def grade(case: dict, out: dict) -> list[str]:
    text = out["text"].lower()
    fails = []
    if out["error"]:
        fails.append(f"error: {out['error']}")
    for s in case.get("all", []):
        if s.lower() not in text:
            fails.append(f"missing '{s}'")
    if case.get("any") and not any(s.lower() in text for s in case["any"]):
        fails.append(f"none of {case['any']}")
    for s in case.get("none", []):
        if s.lower() in text:
            fails.append(f"contains '{s}'")
    if case.get("source") and not any(case["source"].lower() in t.lower() for t in out["sources"]):
        fails.append(f"no source matching '{case['source']}'")
    return fails


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default="http://localhost:3000")
    ap.add_argument("--only", default="")
    ap.add_argument("--min-pass", type=float, default=0.85)
    ap.add_argument("-v", "--verbose", action="store_true", help="print every answer")
    args = ap.parse_args()

    cases = yaml.safe_load(CASES.read_text(encoding="utf-8"))
    if args.only:
        wanted = set(args.only.split(","))
        cases = [c for c in cases if c["id"] in wanted]

    passed, firsts, totals = 0, [], []
    for case in cases:
        try:
            out = ask(args.site, case["q"])
        except Exception as exc:  # noqa: BLE001
            out = {"text": "", "sources": [], "first_s": None, "total_s": 0, "error": str(exc)}
        fails = grade(case, out)
        passed += not fails
        if out["first_s"]:
            firsts.append(out["first_s"])
            totals.append(out["total_s"])
        mark = "PASS" if not fails else "FAIL"
        timing = f"{out['first_s']:.1f}s/{out['total_s']:.1f}s" if out["first_s"] else "-"
        print(f"{mark}  {case['id']:<22} {timing:>12}  {'; '.join(fails)}")
        if fails or args.verbose:
            print(f"      Q: {case['q']}\n      A: {out['text'][:400]!r}\n")

    rate = passed / len(cases) if cases else 0
    if firsts:
        print(
            f"\n{passed}/{len(cases)} passed ({rate:.0%}) | first token median {statistics.median(firsts):.1f}s, "
            f"max {max(firsts):.1f}s | full answer median {statistics.median(totals):.1f}s"
        )
    return 0 if rate >= args.min_pass else 1


if __name__ == "__main__":
    sys.exit(main())
