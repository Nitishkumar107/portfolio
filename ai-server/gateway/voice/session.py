"""One live voice call over a WebSocket.

Wire protocol
  client -> server
    binary                       PCM16 LE, mono, 16 kHz (any frame size)
    {"type": "interrupt"}        stop the current answer (e.g. user tapped "stop")
    {"type": "end"}              hang up
  server -> client
    {"type": "ready", ...}       sample rates and the call's time limit
    {"type": "state", "state": "listening" | "hearing" | "thinking" | "speaking"}
    {"type": "transcript", "turn", "role": "user" | "assistant", "text", "final"}
    {"type": "sources", "turn", "items": [{"n", "title", "url"}]}
    binary                       uint32 LE turn id + PCM16 LE mono 24 kHz audio
    {"type": "interrupt", "turn"}   drop any queued audio of that turn
    {"type": "metrics", "turn", "stt_ms", "first_token_ms", "first_audio_ms"}
    {"type": "error", "code", "message"}

Turn flow: VAD end-of-speech -> Whisper -> (Llama Guard || retrieval) -> LLM stream
-> sentence splitter -> Kokoro per sentence -> audio, while the LLM keeps writing.
Speech from the caller while an answer is in progress cancels it (barge-in).
"""

from __future__ import annotations

import asyncio
import json
import logging
import struct
import time
from collections.abc import Callable
from dataclasses import dataclass

import httpx
import numpy as np
from fastapi import WebSocket, WebSocketDisconnect

from .. import guard
from ..config import Settings
from ..limits import GpuGate, RateLimiter
from ..persona import build_system_prompt, group_docs
from ..rag import Index
from .sentences import SentenceSplitter
from .stt import Stt
from .tts import SAMPLE_RATE as OUT_RATE
from .tts import Tts
from .vad import SAMPLE_RATE as IN_RATE
from .vad import Endpointer, SileroVad

log = logging.getLogger("gateway.voice")

FIXED = {
    "refuse": {
        "en": "Sorry, I can't help with that. Ask me about my projects, experience or services.",
        "hi": "माफ़ कीजिए, इसमें मदद संभव नहीं है। आप मेरे प्रोजेक्ट्स, अनुभव या सेवाओं के बारे में पूछिए।",
    },
    "busy": {
        "en": "I'm getting a lot of calls right now. Please try again in a minute.",
        "hi": "अभी बहुत सारी कॉल्स आ रही हैं। कृपया एक मिनट बाद फिर कोशिश कीजिए।",
    },
    "rate": {
        "en": "We've covered a lot in a short time. Please try again in a few minutes.",
        "hi": "कम समय में काफ़ी बातें हो गईं। कृपया कुछ मिनट बाद फिर कोशिश कीजिए।",
    },
}


@dataclass
class VoiceEngines:
    vad: SileroVad
    stt: Stt
    tts: Tts


@dataclass
class VoiceDeps:
    settings: Settings
    http: httpx.AsyncClient
    index: Index
    gate: GpuGate
    limiter: RateLimiter
    engines: VoiceEngines
    on_turn: Callable[[dict], None] | None = None  # metrics hook (end-of-speech -> first audio)


class VoiceSession:
    def __init__(self, ws: WebSocket, deps: VoiceDeps, client_ip: str):
        self.ws, self.deps, self.client_ip = ws, deps, client_ip
        self.endpointer = Endpointer(deps.engines.vad.stream())
        self.turn = 0
        self.task: asyncio.Task | None = None
        self.history: list[dict] = []
        self.playback_until = 0.0  # estimated end of the assistant audio already sent
        self.audio_sent_for_turn = False
        self.carry_audio: np.ndarray | None = None  # speech of a turn cancelled before it answered
        self._send_lock = asyncio.Lock()

    # ---------- sending ----------
    async def send_json(self, data: dict) -> None:
        async with self._send_lock:
            await self.ws.send_text(json.dumps(data, ensure_ascii=False))

    async def send_audio(self, turn: int, pcm: bytes, seconds: float) -> None:
        async with self._send_lock:
            await self.ws.send_bytes(struct.pack("<I", turn) + pcm)
        now = time.monotonic()
        self.playback_until = max(now, self.playback_until) + seconds

    async def state(self, value: str) -> None:
        await self.send_json({"type": "state", "state": value})

    def assistant_audible(self) -> bool:
        return time.monotonic() < self.playback_until

    def responding(self) -> bool:
        return self.task is not None and not self.task.done()

    # ---------- main loop ----------
    async def run(self) -> None:
        s = self.deps.settings
        started = last_activity = time.monotonic()
        await self.send_json(
            {"type": "ready", "sample_rate_in": IN_RATE, "sample_rate_out": OUT_RATE, "max_seconds": s.voice_max_session_s}
        )
        await self.state("listening")
        try:
            while True:
                now = time.monotonic()
                if self.responding() or self.assistant_audible():
                    last_activity = now
                remaining = min(started + s.voice_max_session_s - now, last_activity + s.voice_idle_s - now)
                if remaining <= 0:
                    code = "time_limit" if now >= started + s.voice_max_session_s else "idle"
                    await self.send_json({"type": "error", "code": code, "message": "Call ended."})
                    return
                try:
                    msg = await asyncio.wait_for(self.ws.receive(), timeout=min(remaining, 5))
                except TimeoutError:
                    continue
                if msg["type"] == "websocket.disconnect":
                    return
                if msg.get("bytes"):
                    self.endpointer.start_threshold_override = 0.85 if self.assistant_audible() else None
                    for event, audio in self.endpointer.push(msg["bytes"]):
                        last_activity = time.monotonic()
                        await self._on_vad(event, audio)
                elif msg.get("text"):
                    try:
                        data = json.loads(msg["text"])
                    except json.JSONDecodeError:
                        continue
                    if data.get("type") == "interrupt":
                        await self.interrupt()
                        await self.state("listening")
                    elif data.get("type") == "end":
                        return
        except WebSocketDisconnect:
            return
        finally:
            if self.task:
                self.task.cancel()

    async def _on_vad(self, event: str, audio: np.ndarray | None) -> None:
        if event == "speech_start":
            if self.responding() or self.assistant_audible():
                await self.interrupt()  # barge-in
            await self.state("hearing")
            return
        assert audio is not None
        if self.carry_audio is not None:  # the caller paused, then kept talking: one utterance
            audio = np.concatenate([self.carry_audio, audio])
            self.carry_audio = None
        self.turn += 1
        self.audio_sent_for_turn = False
        self.task = asyncio.create_task(self._respond(audio, self.turn))

    async def interrupt(self) -> None:
        if self.task and not self.task.done():
            if not self.audio_sent_for_turn and getattr(self.task, "utterance", None) is not None:
                self.carry_audio = self.task.utterance  # nothing said yet: merge with what comes next
            self.task.cancel()
        self.playback_until = 0.0
        await self.send_json({"type": "interrupt", "turn": self.turn})

    # ---------- one turn ----------
    async def _respond(self, audio: np.ndarray, turn: int) -> None:
        asyncio.current_task().utterance = audio  # type: ignore[attr-defined]
        d, s = self.deps, self.deps.settings
        t0 = time.perf_counter()
        metrics: dict = {"type": "metrics", "turn": turn}
        try:
            await self.state("thinking")
            text, lang = await asyncio.to_thread(d.engines.stt.transcribe, audio)
            metrics["stt_ms"] = round((time.perf_counter() - t0) * 1000)
            if not text:
                await self.state("listening")
                return
            await self.send_json({"type": "transcript", "turn": turn, "role": "user", "text": text, "final": True})

            allowed, _ = d.limiter.allow(self.client_ip)
            if not allowed:
                await self._say(turn, FIXED["rate"][lang], t0, metrics)
                return

            last_user = next((m["content"] for m in reversed(self.history) if m["role"] == "user"), "")
            query = f"{last_user[:300]}\n{text}" if len(text) < 60 and last_user else text
            # Speculative: the guard runs alongside the LLM; nothing is spoken or shown until it says safe.
            guard_task = asyncio.create_task(guard.check(text, s, d.http))
            sources = await d.index.search(query, d.http, s.voice_top_k)
            metrics["search_ms"] = round((time.perf_counter() - t0) * 1000) - metrics["stt_ms"]

            docs = group_docs(sources)
            for doc in docs:
                doc["text"] = doc["text"][: s.voice_note_chars]
            await self.send_json(
                {
                    "type": "sources",
                    "turn": turn,
                    "items": [{"n": x["n"], "title": x["title"], "url": x["url"]} for x in docs if x["url"]],
                }
            )
            messages = [
                {"role": "system", "content": build_system_prompt(d.index.profile, docs, "voice")},
                *self.history[-6:],
                {"role": "user", "content": text},
            ]
            if not await d.gate.acquire("voice"):
                guard_task.cancel()
                await self._say(turn, FIXED["busy"][lang], t0, metrics)
                return
            answer = ""
            try:
                answer = await self._stream_answer(turn, messages, t0, metrics, guard_task)
                if answer is None:  # the guard flagged the question: drop the draft, refuse
                    answer = ""
                    await self._say(turn, FIXED["refuse"][lang], t0, metrics)
                    return
            except asyncio.CancelledError:
                guard_task.cancel()
                answer = getattr(self, "_partial", "")
                raise
            finally:
                d.gate.release()
                self.history += [{"role": "user", "content": text}]
                if answer:
                    self.history += [{"role": "assistant", "content": answer}]
            await self.send_json(metrics)
            if d.on_turn:
                d.on_turn(metrics)
            await self.state("listening")
        except asyncio.CancelledError:
            raise
        except Exception:
            log.exception("voice turn failed")
            await self.send_json({"type": "error", "code": "turn_failed", "message": "Sorry, something went wrong."})
            await self.state("listening")

    async def _say(self, turn: int, text: str, t0: float, metrics: dict) -> None:
        await self.send_json({"type": "transcript", "turn": turn, "role": "assistant", "text": text, "final": True})
        pcm, seconds = await asyncio.to_thread(self.deps.engines.tts.synthesize, text)
        if pcm:
            await self.state("speaking")
            self.audio_sent_for_turn = True
            await self.send_audio(turn, pcm, seconds)
            metrics["first_audio_ms"] = round((time.perf_counter() - t0) * 1000)
        await self.send_json(metrics)
        await self.state("listening")

    async def _stream_answer(
        self, turn: int, messages: list[dict], t0: float, metrics: dict, guard_task: asyncio.Task
    ) -> str | None:
        """Stream the LLM answer as audio. Returns None if the guard flagged the question."""
        d, s = self.deps, self.deps.settings
        splitter = SentenceSplitter()
        queue: asyncio.Queue[str | None] = asyncio.Queue()
        self._partial = ""
        cleared = asyncio.Event()  # set once the guard verdict is "safe"
        flagged = asyncio.Event()

        async def check_guard() -> None:
            verdict = await guard_task
            metrics["guard_ms"] = round((time.perf_counter() - t0) * 1000)
            (cleared if verdict["safe"] else flagged).set()

        guard_waiter = asyncio.create_task(check_guard())

        async def speak() -> None:
            await guard_waiter
            if flagged.is_set():
                return
            while (sentence := await queue.get()) is not None:
                pcm, seconds = await asyncio.to_thread(d.engines.tts.synthesize, sentence)
                if not pcm:
                    continue
                if not self.audio_sent_for_turn:
                    self.audio_sent_for_turn = True
                    metrics["first_audio_ms"] = round((time.perf_counter() - t0) * 1000)
                    await self.state("speaking")
                await self.send_audio(turn, pcm, seconds)

        speaker = asyncio.create_task(speak())
        body = {
            "model": s.model_for("chat"),
            "messages": messages,
            "stream": True,
            "reasoning_effort": "none",
            "max_tokens": s.voice_max_tokens,
            "temperature": 0.4,
        }
        try:
            async with d.http.stream("POST", f"{s.ollama_url}/v1/chat/completions", json=body) as res:
                res.raise_for_status()
                async for line in res.aiter_lines():
                    if not line.startswith("data: ") or line == "data: [DONE]":
                        continue
                    try:
                        chunk = json.loads(line[6:])
                    except json.JSONDecodeError:
                        continue
                    for choice in chunk.get("choices") or []:
                        delta = (choice.get("delta") or {}).get("content")
                        if not delta:
                            continue
                        if "first_token_ms" not in metrics:
                            metrics["first_token_ms"] = round((time.perf_counter() - t0) * 1000)
                        if flagged.is_set():
                            break
                        self._partial += delta
                        for sentence in splitter.feed(delta):
                            queue.put_nowait(sentence)
                            if cleared.is_set():  # captions only once the question is known safe
                                await self.send_json(
                                    {"type": "transcript", "turn": turn, "role": "assistant", "text": self._partial, "final": False}
                                )
                    if flagged.is_set():
                        break
            for sentence in splitter.flush():
                queue.put_nowait(sentence)
            queue.put_nowait(None)
            await speaker
        finally:
            for task in (speaker, guard_waiter):
                if not task.done():
                    task.cancel()
        if flagged.is_set():
            self._partial = ""
            return None
        answer = self._partial.strip()
        await self.send_json({"type": "transcript", "turn": turn, "role": "assistant", "text": answer, "final": True})
        return answer
