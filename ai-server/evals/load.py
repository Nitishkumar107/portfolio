"""Load test: N concurrent visitors chatting through the real site route, plus one Lab-style
request (solution architect) competing for the GPU.

Usage: uv run python evals/load.py [--site http://localhost:3000] [--users 5] [--turns 3]
"""

from __future__ import annotations

import argparse
import asyncio
import json
import statistics
import time
import uuid

import httpx

QUESTIONS = [
    "What do you do at NstarX?",
    "Have you deployed LLMs on-prem?",
    "What projects have you built with RAG?",
    "Which programming languages do you use?",
    "Tell me about your voice AI work.",
    "What services do you offer?",
    "Where did you study?",
    "What is GenAI Lab?",
]


async def chat_turn(client: httpx.AsyncClient, site: str, question: str, ip: str) -> dict:
    body = {"messages": [{"id": str(uuid.uuid4()), "role": "user", "parts": [{"type": "text", "text": question}]}]}
    t0 = time.perf_counter()
    first = None
    text = ""
    error = None
    async with client.stream("POST", f"{site}/api/ai/chat", json=body, headers={"x-forwarded-for": ip}) as res:
        if res.status_code != 200:
            return {"ok": False, "status": res.status_code, "error": (await res.aread()).decode()[:120]}
        async for line in res.aiter_lines():
            if not line.startswith("data: ") or line == "data: [DONE]":
                continue
            part = json.loads(line[6:])
            if part.get("type") == "text-delta":
                first = first or time.perf_counter() - t0
                text += part.get("delta", "")
            elif part.get("type") == "error":
                error = part.get("errorText")
    total = time.perf_counter() - t0
    ok = error is None and len(text) > 20
    return {"ok": ok, "first": first, "total": total, "error": error, "chars": len(text)}


async def user(client: httpx.AsyncClient, site: str, n: int, turns: int) -> list[dict]:
    ip = f"203.0.113.{10 + n}"  # one simulated visitor per IP, like real traffic
    out = []
    for t in range(turns):
        out.append(await chat_turn(client, site, QUESTIONS[(n + t) % len(QUESTIONS)], ip))
    return out


async def architect(client: httpx.AsyncClient, site: str) -> dict:
    t0 = time.perf_counter()
    res = await client.post(f"{site}/api/ai/scope", headers={"x-forwarded-for": "203.0.113.99"}, json={
        "need": "We want a WhatsApp assistant that answers customer questions about orders from our database and policies.",
        "industry": "Retail", "users": "1,000-10,000", "data": "Both", "deployment": "Cloud is fine",
        "integrations": ["WhatsApp", "CRM"], "timeline": "1-3 months", "budget": "5-15k USD",
    })
    return {"ok": res.status_code == 200, "status": res.status_code, "total": time.perf_counter() - t0}


async def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--site", default="http://localhost:3000")
    ap.add_argument("--users", type=int, default=5)
    ap.add_argument("--turns", type=int, default=3)
    a = ap.parse_args()
    async with httpx.AsyncClient(timeout=180) as client:
        t0 = time.perf_counter()
        results = await asyncio.gather(architect(client, a.site), *(user(client, a.site, n, a.turns) for n in range(a.users)))
        wall = time.perf_counter() - t0
    arch, turns = results[0], [r for u in results[1:] for r in u]
    failed = [r for r in turns if not r["ok"]]
    firsts = [r["first"] for r in turns if r.get("first")]
    totals = [r["total"] for r in turns if r.get("total")]
    print(f"{a.users} users x {a.turns} turns = {len(turns)} chat turns in {wall:.1f}s, plus 1 architect brief")
    print(f"chat: {len(turns) - len(failed)}/{len(turns)} ok | first token p50 {statistics.median(firsts):.2f}s max {max(firsts):.2f}s "
          f"| full answer p50 {statistics.median(totals):.2f}s max {max(totals):.2f}s")
    print(f"architect: {'ok' if arch['ok'] else 'FAILED ' + str(arch.get('status'))} in {arch['total']:.1f}s")
    for r in failed[:5]:
        print("  failure:", r)
    return 0 if not failed and arch["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
