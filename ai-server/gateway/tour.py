"""Guided site tour: a short narrated walk through the homepage, one script per persona.

The script is written by the local LLM from the indexed content, filtered so it never
states a number that isn't in the content, then rendered once with Kokoro and cached on
disk. The cache key includes the content hash, so publishing in Sanity (which re-ingests)
produces a fresh tour on the next request.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
import struct
from pathlib import Path
from typing import Any

import httpx

from .config import Settings

PERSONAS = ("recruiter", "client")
SECTIONS = ("home", "about", "experience", "skills", "projects", "services", "contact")
ORDER = {
    "recruiter": ["home", "about", "experience", "projects", "skills", "contact"],
    "client": ["home", "services", "projects", "about", "contact"],
}
FOCUS = {
    "recruiter": "a recruiter or hiring manager: current role, career path, the strongest projects and how to check fit (the job fit checker on this site)",
    "client": "a business that may hire them: the services, proof from real projects, how they work, and the free AI solution architect on this site",
}

SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "steps": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "section": {"type": "string", "enum": list(SECTIONS)},
                    "text": {"type": "string", "description": "1-2 spoken sentences, max 28 words, first person"},
                },
                "required": ["section", "text"],
            },
        }
    },
    "required": ["steps"],
}

_GENDERED_RE = re.compile(r"\b(he|she|him|his|her|hers|he's|she's|he’s|she’s|himself|herself)\b", re.IGNORECASE)
_NUM_RE = re.compile(r"\d+(?:[.,]\d+)?")
_SENT_RE = re.compile(r"(?<=[.!?])\s+")


def _numbers(text: str) -> set[str]:
    return {n.replace(",", "") for n in _NUM_RE.findall(text)}


def tour_notes(chunks: list) -> str:
    """Profile, career overview, services and one line per public project."""
    parts: list[str] = []
    seen: set[str] = set()
    for c in chunks:
        if c.doc_id in seen:
            continue
        if c.doc_type in ("profile", "overview", "service") or (c.doc_type == "project" and c.url):
            seen.add(c.doc_id)
            text = c.text if c.doc_type != "project" else c.text[:400]
            parts.append(text)
    return "\n\n".join(parts)[:9000]


def build_prompt(persona: str, notes: str, owner: str) -> str:
    first = owner.split(" ")[0]
    order = ", ".join(ORDER[persona])
    return f"""Write the narration for a 60-second guided tour of {owner}'s portfolio website, for {FOCUS[persona]}.
It is spoken aloud by {first}'s AI twin, in the first person as {first}.

# Facts (the ONLY source you may use)
{notes}

# Rules
- One step per section, in this order: {order}. Each step: 1-2 natural spoken sentences, at most 28 words.
- Always speak in the first person as {first} ("I", "my work"). Never refer to {first} as he, she, him, his or her.
- The first step greets the visitor: "Hi, I'm {first}'s AI twin" and says this is a quick tour of my work.
- The last step (contact) invites them to ask a question, try the tools on the site, or get in touch.
- Spoken style: no Markdown, no URLs, no lists, no emojis. Say "AI", "RAG", "LLM" as written.
- Never state a number, employer, client or tool that is not in the facts. Prefer specific names from the facts over generic claims.
- No clichés ("passionate", "cutting-edge", "rockstar")."""


def fallback_text(section: str, first: str) -> str | None:
    return {
        "home": f"Hi, I'm {first}'s AI twin. Here's a quick tour of my work.",
        "contact": "Questions? Ask me in the chat, try the tools on this site, or get in touch.",
    }.get(section)


def clean_steps(persona: str, steps: list[dict], notes: str, first: str = "the owner") -> list[dict]:
    """Keep known sections in persona order (first occurrence).

    Drops sentences with numbers that aren't in the notes or with gendered pronouns
    (the owner's pronouns are never inferred); greeting and closing fall back to fixed text.
    """
    allowed = _numbers(notes)
    by_section: dict[str, str] = {}
    for s in steps:
        section = str(s.get("section") or "").strip().lower()
        if section not in SECTIONS or section in by_section:
            continue
        sentences = [
            x for x in _SENT_RE.split(str(s.get("text") or "").strip())
            if x and _numbers(x) <= allowed and not _GENDERED_RE.search(x)
        ]
        text = " ".join(sentences)[:260].strip() or fallback_text(section, first)
        if text:
            by_section[section] = text
    for section in ("home", "contact"):
        if section in ORDER[persona] and section not in by_section:
            by_section[section] = fallback_text(section, first) or ""
    return [{"section": sec, "text": by_section[sec]} for sec in ORDER[persona] if sec in by_section]


def wav_bytes(pcm: bytes, sample_rate: int = 24000) -> bytes:
    """PCM16 mono -> a WAV file."""
    header = b"RIFF" + struct.pack("<I", 36 + len(pcm)) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, sample_rate, sample_rate * 2, 2, 16)
    header += b"data" + struct.pack("<I", len(pcm))
    return header + pcm


class TourCache:
    def __init__(self, root: Path):
        self.root = root
        self._locks = {p: asyncio.Lock() for p in PERSONAS}

    def _dir(self, persona: str) -> Path:
        return self.root / persona

    def version(self, persona: str, content_hash: str, voice: str) -> str:
        return hashlib.sha256(f"{persona}|{content_hash}|{voice}|v3".encode()).hexdigest()[:12]

    def load(self, persona: str, version: str) -> dict | None:
        meta = self._dir(persona) / "tour.json"
        if not meta.exists():
            return None
        data = json.loads(meta.read_text(encoding="utf-8"))
        return data if data.get("version") == version else None

    def audio_path(self, persona: str, i: int) -> Path:
        return self._dir(persona) / f"{i}.wav"

    async def get_or_build(
        self, persona: str, *, chunks: list, content_hash: str, owner: str, tts, settings: Settings, client: httpx.AsyncClient,
    ) -> dict:
        version = self.version(persona, content_hash, settings.tts_voice_en)
        cached = self.load(persona, version)
        if cached:
            return cached
        async with self._locks[persona]:
            cached = self.load(persona, version)  # built while we waited
            if cached:
                return cached
            notes = tour_notes(chunks)
            steps: list[dict] = []
            for _attempt in range(2):  # retry once if filtering left too little
                res = await client.post(
                    f"{settings.ollama_url}/api/chat",
                    json={
                        "model": settings.model_for("chat"),
                        "messages": [{"role": "user", "content": build_prompt(persona, notes, owner)}],
                        "format": SCHEMA,
                        "stream": False,
                        "think": False,
                        "keep_alive": -1,
                        "options": {"temperature": 0.4, "num_predict": 900},
                    },
                    timeout=120,
                )
                res.raise_for_status()
                raw = json.loads(res.json()["message"]["content"]).get("steps") or []
                steps = clean_steps(persona, raw, notes, owner.split(" ")[0])
                if len(steps) >= len(ORDER[persona]) - 1:
                    break
            if len(steps) < 3:
                raise ValueError("tour script too short")
            folder = self._dir(persona)
            folder.mkdir(parents=True, exist_ok=True)
            for i, step in enumerate(steps):
                pcm, seconds = await asyncio.to_thread(tts.synthesize, step["text"])
                self.audio_path(persona, i).write_bytes(wav_bytes(pcm))
                step["duration"] = round(seconds, 2)
            data = {"version": version, "persona": persona, "steps": steps}
            (folder / "tour.json").write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            return data
