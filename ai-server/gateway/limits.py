"""Per-client rate limiting and a concurrency gate for the GPU."""

from __future__ import annotations

import asyncio
import time
from collections import defaultdict, deque


class RateLimiter:
    """Sliding window: at most `limit` requests per `window` seconds per client."""

    def __init__(self, limit: int, window: int):
        self.limit, self.window = limit, window
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, client_id: str) -> tuple[bool, int]:
        now = time.monotonic()
        q = self.hits[client_id]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False, int(self.window - (now - q[0])) + 1
        q.append(now)
        return True, 0


class GpuGate:
    """Caps concurrent generations; callers wait in line up to `timeout` seconds."""

    def __init__(self, max_concurrent: int, timeout: float):
        self.sem = asyncio.Semaphore(max_concurrent)
        self.timeout = timeout
        self.waiting = 0
        self.active = 0

    async def acquire(self) -> bool:
        self.waiting += 1
        try:
            await asyncio.wait_for(self.sem.acquire(), self.timeout)
            self.active += 1
            return True
        except TimeoutError:
            return False
        finally:
            self.waiting -= 1

    def release(self) -> None:
        self.active -= 1
        self.sem.release()
