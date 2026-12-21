"""Idle-time jobs: work that only runs when nobody is using the site.

A job starts only after `idle_after_s` without visitor requests and with no live voice call.
Jobs call `ctx.checkpoint()` between units of work; if a visitor arrived since the job started,
that raises `Preempted` and the job stops (it is retried in the next quiet window). GPU calls made
by jobs use the "job" priority, the lowest, so a visitor's request is always served next.
State is kept in data/jobs.json so the "How it works" page can show the last results.
"""

from __future__ import annotations

import asyncio
import json
import logging
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

log = logging.getLogger("gateway.jobs")


class Preempted(Exception):
    """A visitor arrived: stop and give the GPU back."""


@dataclass
class Job:
    name: str
    title: str
    every_s: int
    run: Callable[[JobContext], Awaitable[dict]]
    # False when the job's output is gone (e.g. an in-memory cache after a restart): run it again now
    ready: Callable[[], bool] | None = None


class JobContext:
    def __init__(self, scheduler: Scheduler, job: Job, force: bool):
        self.scheduler, self.job, self.force = scheduler, job, force
        self.started = time.time()
        self.progress = ""

    def checkpoint(self, progress: str = "") -> None:
        """Call between units of work. Raises Preempted if a visitor showed up since the job started."""
        if progress:
            self.progress = progress
        if not self.force and self.scheduler.busy_since(self.started):
            raise Preempted(self.progress)


class Scheduler:
    def __init__(self, jobs: list[Job], state_path: Path, idle_after_s: float = 600, tick_s: float = 20,
                 voice_active: Callable[[], bool] = lambda: False, enabled: bool = True):
        self.jobs = {j.name: j for j in jobs}
        self.state_path = state_path
        self.idle_after_s = idle_after_s
        self.tick_s = tick_s
        self.voice_active = voice_active
        self.enabled = enabled
        self.last_activity = time.time()  # a restart counts as activity: wait a full quiet window
        self.running: str | None = None
        self.state: dict[str, dict] = self._load()

    # ---- activity ----
    def touch(self) -> None:
        self.last_activity = time.time()

    def busy_since(self, t: float) -> bool:
        return self.last_activity > t or self.voice_active()

    def idle_for(self) -> float:
        return 0.0 if self.voice_active() else time.time() - self.last_activity

    # ---- state ----
    def _load(self) -> dict:
        try:
            return json.loads(self.state_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return {}

    def _save(self) -> None:
        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.state_path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.state, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp.replace(self.state_path)

    def due(self, now: float | None = None) -> Job | None:
        """The most overdue job, or None."""
        now = now or time.time()
        best, lateness = None, 0.0
        for job in self.jobs.values():
            last_ok = self.state.get(job.name, {}).get("last_ok", 0)
            late = now - last_ok - job.every_s
            if job.ready is not None and not job.ready():
                late = max(late, 0.0)
            if late >= 0 and (best is None or late > lateness):
                best, lateness = job, late
        return best

    # ---- running ----
    async def run_job(self, name: str, force: bool = False) -> dict:
        job = self.jobs[name]
        ctx = JobContext(self, job, force)
        self.running = name
        st = self.state.setdefault(name, {})
        st["last_started"] = ctx.started
        log.info("idle job %s started%s", name, " (forced)" if force else "")
        try:
            summary = await job.run(ctx)
            st.update(last_ok=time.time(), last_status="ok", summary=summary, error=None)
        except Preempted as p:
            st.update(last_status="preempted", error=f"paused for a visitor ({p})" if str(p) else "paused for a visitor")
            log.info("idle job %s preempted at %s", name, p)
        except Exception as exc:  # noqa: BLE001 - a failing job must never take the gateway down
            st.update(last_status="error", error=f"{type(exc).__name__}: {str(exc)[:200]}")
            log.warning("idle job %s failed: %s", name, exc)
        finally:
            self.running = None
            st["last_finished"] = time.time()
            st["duration_s"] = round(st["last_finished"] - ctx.started, 1)
            self._save()
        return st

    async def loop(self) -> None:
        while True:
            await asyncio.sleep(self.tick_s)
            if not self.enabled or self.running or self.idle_for() < self.idle_after_s:
                continue
            job = self.due()
            if job is not None:
                await self.run_job(job.name)

    def snapshot(self) -> dict[str, Any]:
        """Public-safe view for the stats page."""
        return {
            "idle_for_s": int(self.idle_for()),
            "idle_after_s": int(self.idle_after_s),
            "running": self.running,
            "jobs": [
                {
                    "name": j.name,
                    "title": j.title,
                    "every_h": round(j.every_s / 3600, 1),
                    **{k: self.state.get(j.name, {}).get(k) for k in ("last_ok", "last_status", "last_finished", "duration_s", "summary")},
                }
                for j in self.jobs.values()
            ],
        }
