"""Live gateway statistics for the public "How this site works" page.

In-memory and approximate on purpose: rolling windows of the last requests, daily counters
that reset at midnight UTC, and GPU readings from nvidia-smi cached for a few seconds.
"""

from __future__ import annotations

import asyncio
import shutil
import statistics
import time
from collections import deque
from datetime import UTC, datetime


class Metrics:
    def __init__(self) -> None:
        self.started = time.time()
        self.first_token_ms: deque[float] = deque(maxlen=200)
        self.tokens_per_s: deque[float] = deque(maxlen=200)
        self.voice_reply_ms: deque[float] = deque(maxlen=200)
        self.queue_wait_ms: deque[float] = deque(maxlen=200)
        self._day = ""
        self.today: dict[str, int] = {}
        self._gpu: dict | None = None
        self._gpu_at = 0.0

    def count(self, event: str) -> None:
        day = datetime.now(UTC).strftime("%Y-%m-%d")
        if day != self._day:
            self._day, self.today = day, {}
        self.today[event] = self.today.get(event, 0) + 1

    def record_generation(self, first_token_ms: float | None, tokens: int, seconds: float) -> None:
        if first_token_ms is not None:
            self.first_token_ms.append(first_token_ms)
        if tokens >= 8 and seconds > 0.2:
            self.tokens_per_s.append(tokens / seconds)

    @staticmethod
    def _p50(values: deque[float]) -> float | None:
        return round(statistics.median(values), 1) if values else None

    async def gpu(self) -> dict | None:
        """GPU name, VRAM and utilisation via nvidia-smi (cached 5 s); None without an NVIDIA GPU."""
        if time.monotonic() - self._gpu_at < 5:
            return self._gpu
        self._gpu_at = time.monotonic()
        exe = shutil.which("nvidia-smi")
        if not exe:
            self._gpu = None
            return None
        try:
            proc = await asyncio.create_subprocess_exec(
                exe,
                "--query-gpu=name,memory.used,memory.total,utilization.gpu,temperature.gpu",
                "--format=csv,noheader,nounits",
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.DEVNULL,
            )
            out, _ = await asyncio.wait_for(proc.communicate(), 3)
            name, used, total, util, temp = [x.strip() for x in out.decode().splitlines()[0].split(",")]
            self._gpu = {
                "name": name,
                "vram_used_gb": round(float(used) / 1024, 1),
                "vram_total_gb": round(float(total) / 1024, 1),
                "utilization_pct": int(float(util)),
                "temperature_c": int(float(temp)),
            }
        except Exception:  # noqa: BLE001
            self._gpu = None
        return self._gpu

    async def snapshot(self) -> dict:
        return {
            "uptime_s": int(time.time() - self.started),
            "first_token_ms_p50": self._p50(self.first_token_ms),
            "tokens_per_s_p50": self._p50(self.tokens_per_s),
            "voice_reply_ms_p50": self._p50(self.voice_reply_ms),
            # Time a chat spent waiting for a GPU slot; p50 is 0 when nobody else is talking
            "queue_wait_ms_p50": self._p50(self.queue_wait_ms),
            "queue_wait_ms_max": round(max(self.queue_wait_ms), 1) if self.queue_wait_ms else None,
            "today": dict(self.today),
            "gpu": await self.gpu(),
        }
