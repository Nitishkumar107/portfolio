"""Live gateway statistics: the public "How this site works" page and Prometheus (/metrics).

The page uses in-memory rolling windows of the last requests, daily counters that reset at
midnight UTC, and GPU readings from nvidia-smi cached for a few seconds. The same events also
feed Prometheus counters and histograms for the Grafana dashboard (ai-server/observability).
"""

from __future__ import annotations

import asyncio
import shutil
import statistics
import time
from collections import deque
from collections.abc import Callable
from datetime import UTC, datetime

from prometheus_client import CollectorRegistry, Counter, Histogram
from prometheus_client.core import GaugeMetricFamily

# Every metrics.count() event; listed so their series exist from start (see __init__)
KNOWN_EVENTS = (
    "agent_runs",
    "architect_briefs",
    "chat_turns",
    "fit_checks",
    "sql_questions",
    "test_runs",
    "vision_runs",
    "voice_calls",
)
MS_BUCKETS = (50, 100, 250, 500, 1000, 2000, 4000, 8000, 15000, 30000, 60000)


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
        # Prometheus: no visitor data, only counts and timings
        self.registry = CollectorRegistry()
        self.events = Counter(
            "portfolio_events",
            "Visitor-facing events by kind",
            ["event"],
            registry=self.registry,
        )
        self.first_token = Histogram(
            "portfolio_first_token_ms",
            "Time to first token once a chat reaches the GPU",
            buckets=MS_BUCKETS,
            registry=self.registry,
        )
        self.tps = Histogram(
            "portfolio_tokens_per_second",
            "Generation speed per answer",
            buckets=(5, 10, 20, 30, 40, 50, 60, 80, 100, 150),
            registry=self.registry,
        )
        self.queue_wait = Histogram(
            "portfolio_queue_wait_ms",
            "Time a chat waited for a GPU slot",
            buckets=(0, *MS_BUCKETS),
            registry=self.registry,
        )
        self.voice_reply = Histogram(
            "portfolio_voice_reply_ms",
            "End of speech to first audio in voice calls",
            buckets=MS_BUCKETS,
            registry=self.registry,
        )
        # Start known event series at 0, so Prometheus' increase() counts their first occurrence
        for event in KNOWN_EVENTS:
            self.events.labels(event)

    def count(self, event: str) -> None:
        day = datetime.now(UTC).strftime("%Y-%m-%d")
        if day != self._day:
            self._day, self.today = day, {}
        self.today[event] = self.today.get(event, 0) + 1
        self.events.labels(event).inc()

    def observe_queue_wait(self, ms: float) -> None:
        self.queue_wait_ms.append(ms)
        self.queue_wait.observe(ms)

    def observe_voice_reply(self, ms: float) -> None:
        self.voice_reply_ms.append(ms)
        self.voice_reply.observe(ms)

    def record_generation(
        self, first_token_ms: float | None, tokens: int, seconds: float
    ) -> None:
        if first_token_ms is not None:
            self.first_token_ms.append(first_token_ms)
            self.first_token.observe(first_token_ms)
        if tokens >= 8 and seconds > 0.2:
            self.tokens_per_s.append(tokens / seconds)
            self.tps.observe(tokens / seconds)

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
            name, used, total, util, temp = [
                x.strip() for x in out.decode().splitlines()[0].split(",")
            ]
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
            "queue_wait_ms_max": round(max(self.queue_wait_ms), 1)
            if self.queue_wait_ms
            else None,
            "today": dict(self.today),
            "gpu": await self.gpu(),
        }


class StateCollector:
    """Gauges read at scrape time (GPU, queue, models, jobs), so Prometheus always sees the live state."""

    def __init__(self, read: Callable[[], dict]):
        self.read = read

    def collect(self):
        state = self.read()

        def gauge(name: str, doc: str, value: float | None, **labels: str):
            if value is None:
                return None
            g = GaugeMetricFamily(name, doc, labels=list(labels))
            g.add_metric(list(labels.values()), float(value))
            return g

        gpu = state.get("gpu") or {}
        families = [
            gauge(
                "portfolio_gpu_vram_used_bytes",
                "VRAM in use",
                gpu.get("vram_used_gb") and gpu["vram_used_gb"] * 1024**3,
            ),
            gauge(
                "portfolio_gpu_vram_total_bytes",
                "VRAM size",
                gpu.get("vram_total_gb") and gpu["vram_total_gb"] * 1024**3,
            ),
            gauge(
                "portfolio_gpu_utilization_ratio",
                "GPU busy (0-1)",
                gpu["utilization_pct"] / 100
                if gpu.get("utilization_pct") is not None
                else None,
            ),
            gauge(
                "portfolio_gpu_temperature_celsius",
                "GPU temperature",
                gpu.get("temperature_c"),
            ),
            gauge(
                "portfolio_queue_active",
                "Generations running on the GPU",
                state["queue_active"],
            ),
            gauge(
                "portfolio_queue_waiting",
                "Requests waiting for a GPU slot",
                state["queue_waiting"],
            ),
            gauge(
                "portfolio_queue_slots",
                "GPU slots (MAX_CONCURRENT_CHATS)",
                state["queue_slots"],
            ),
            gauge(
                "portfolio_voice_sessions", "Live voice calls", state["voice_sessions"]
            ),
            gauge(
                "portfolio_index_chunks",
                "Knowledge chunks indexed",
                state["index_chunks"],
            ),
            gauge(
                "portfolio_idle_seconds",
                "Seconds since the last visitor request",
                state["idle_for_s"],
            ),
            gauge("portfolio_model_swaps", "Model swaps since start", state["swaps"]),
            gauge("portfolio_uptime_seconds", "Gateway uptime", state["uptime_s"]),
        ]
        mode = GaugeMetricFamily(
            "portfolio_model_mode",
            "1 for the model set in VRAM now",
            labels=["mode", "chat_model"],
        )
        for m, model in state["modes"].items():
            mode.add_metric([m, model], 1.0 if m == state["mode"] else 0.0)
        families.append(mode)
        last_swap = state.get("last_swap_s")
        families.append(
            gauge(
                "portfolio_model_swap_last_seconds",
                "Duration of the last model swap",
                last_swap,
            )
        )
        jobs_ok = GaugeMetricFamily(
            "portfolio_job_last_success_timestamp",
            "Unix time a background job last finished OK",
            labels=["task"],
        )
        jobs_dur = GaugeMetricFamily(
            "portfolio_job_last_duration_seconds",
            "Duration of the last run of a background job",
            labels=["task"],
        )
        jobs_status = GaugeMetricFamily(
            "portfolio_job_last_status",
            "1 for the status of the last run",
            labels=["task", "status"],
        )
        for j in state["jobs"]:
            if j.get("last_ok"):
                jobs_ok.add_metric([j["name"]], j["last_ok"])
            if j.get("duration_s") is not None:
                jobs_dur.add_metric([j["name"]], j["duration_s"])
            for st in ("ok", "preempted", "error"):
                jobs_status.add_metric(
                    [j["name"], st], 1.0 if j.get("last_status") == st else 0.0
                )
        families += [jobs_ok, jobs_dur, jobs_status]
        evals = state.get("evals")
        if evals:
            families.append(
                gauge(
                    "portfolio_evals_passed_ratio",
                    "Share of twin eval cases that passed in the last run",
                    evals["passed"] / max(1, evals["total"]),
                )
            )
        yield from (f for f in families if f is not None)
