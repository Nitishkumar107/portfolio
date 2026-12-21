"""On-demand model swap: which chat-sized model sits in VRAM right now.

16 GB holds one ~10 GB model next to guard, embeddings, speech and TTS, so the 14B chat model
and a vision model can't both be loaded. Two modes:

- standard: the 14B chat model (best answers).
- vision:   one 8B vision-language model that reads images for the Lab AND answers chat as a
            fallback, so the site keeps talking while a vision demo runs.

A swap takes every GPU slot first, so no answer is cut off mid-stream by an unload. Vision mode
falls back to standard after `hold_s` without vision use, and only when no generation is running.
It also re-pins the expected models every minute: Ollama's OpenAI-style endpoint resets a
model's keep-alive to 5 minutes on each call, which would otherwise unload the hot set.
"""

from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass, field

import httpx

from .limits import GpuGate

log = logging.getLogger("gateway.models")

MODES = ("standard", "vision")


@dataclass
class Swap:
    to: str
    seconds: float
    at: float


@dataclass
class ModelManager:
    gate: GpuGate
    client: Callable[[], httpx.AsyncClient]
    ollama_url: str
    models: dict[str, str]  # mode -> model that answers chat in that mode
    hold_s: float = 300.0
    unload_wait_s: float = 15.0
    mode: str = "standard"
    last_vision: float = 0.0
    swapping: str | None = None  # target mode while a swap runs
    history: list[Swap] = field(default_factory=list)
    on_change: Callable[[str], None] | None = (
        None  # gets the model that now answers chat
    )
    _lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def chat_model(self) -> str:
        return self.models[self.mode]

    @property
    def vision_model(self) -> str:
        return self.models["vision"]

    def touch_vision(self) -> None:
        self.last_vision = time.monotonic()

    async def ensure(self, mode: str, kind: str = "lab") -> float | None:
        """Switch to `mode` if needed. Returns the swap time in seconds, None when already there.

        Raises TimeoutError when the GPU stayed busy (the caller tells the visitor to retry).
        """
        if mode not in MODES:
            raise ValueError(mode)
        if mode == "vision":
            self.touch_vision()
        if self.mode == mode:
            return None
        async with self._lock:
            if self.mode == mode:  # someone else swapped while we waited for the lock
                return None
            held = 0
            try:
                for _ in range(
                    self.gate.max
                ):  # every slot: nothing is generating while we swap
                    if not await self.gate.acquire(kind):
                        raise TimeoutError("GPU busy")
                    held += 1
                self.swapping = mode
                started = time.monotonic()
                old, new = self.models[self.mode], self.models[mode]
                if old != new:
                    await self._unload(old)
                    await self._load(new)
                self.mode = mode
                if self.on_change:
                    self.on_change(new)
                seconds = round(time.monotonic() - started, 1)
                self.history = [*self.history[-19:], Swap(mode, seconds, time.time())]
                log.info("model swap -> %s (%s) in %.1fs", mode, new, seconds)
                return seconds
            finally:
                self.swapping = None
                for _ in range(held):
                    self.gate.release()

    async def _unload(self, model: str) -> None:
        http = self.client()
        await http.post(
            f"{self.ollama_url}/api/generate",
            json={"model": model, "keep_alive": 0},
            timeout=60,
        )
        deadline = time.monotonic() + self.unload_wait_s
        while (
            time.monotonic() < deadline
        ):  # VRAM is freed a moment after the call returns
            if model not in await self.loaded():
                return
            await asyncio.sleep(0.25)
        log.warning(
            "model %s still listed as loaded after %.0fs", model, self.unload_wait_s
        )

    async def _load(self, model: str) -> None:
        res = await self.client().post(
            f"{self.ollama_url}/api/generate",
            json={"model": model, "keep_alive": -1},
            timeout=300,
        )
        res.raise_for_status()

    async def loaded(self) -> set[str]:
        res = await self.client().get(f"{self.ollama_url}/api/ps", timeout=5)
        names = set()
        for m in res.json().get("models", []):
            names.add(m["name"])
            names.add(m["name"].removesuffix(":latest"))
        return names

    async def pin(self, models: list[str]) -> None:
        """Keep the current mode's models loaded forever (a load request is a no-op if resident)."""
        if self._lock.locked():
            return
        for model in models:
            try:
                await self.client().post(
                    f"{self.ollama_url}/api/generate",
                    json={"model": model, "keep_alive": -1},
                    timeout=300,
                )
            except Exception as exc:  # noqa: BLE001
                log.warning("pin %s failed: %s", model, exc)

    def should_return(self) -> bool:
        return (
            self.mode != "standard"
            and time.monotonic() - self.last_vision >= self.hold_s
            and self.gate.active == 0
            and self.gate.waiting == 0
        )

    async def loop(
        self, others: Callable[[], list[str]], every_s: float = 60.0
    ) -> None:
        while True:
            await asyncio.sleep(every_s)
            try:
                if self.should_return():
                    await self.ensure("standard", "job")
                await self.pin([self.chat_model, *others()])
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                log.warning("model loop: %s", exc)

    def snapshot(self) -> dict:
        last = self.history[-1] if self.history else None
        return {
            "mode": self.mode,
            "chat_model": self.chat_model,
            "swapping": self.swapping,
            "hold_s": self.hold_s,
            "vision_idle_s": round(time.monotonic() - self.last_vision)
            if self.mode == "vision"
            else None,
            "swaps": len(self.history),
            "last_swap": {"to": last.to, "seconds": last.seconds, "at": last.at}
            if last
            else None,
        }
