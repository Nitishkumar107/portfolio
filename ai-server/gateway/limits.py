"""Per-client rate limiting and a concurrency gate for the GPU."""

from __future__ import annotations

import asyncio
import heapq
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


# Lower number = served first when the GPU is full.
PRIORITY = {"voice": 0, "chat": 1, "lab": 2, "job": 3}


class GpuGate:
    """Caps concurrent generations. When full, waiters are served by priority, then arrival.

    Live voice goes first (someone is waiting on the line), then visitors' chat, then Lab
    demos and visitor tools, then background jobs.
    """

    def __init__(self, max_concurrent: int, timeout: float, timeouts: dict[str, float] | None = None):
        self.max = max_concurrent
        self.timeout = timeout
        self.timeouts = timeouts or {}
        self.active = 0
        self._waiters: list[tuple[int, int, asyncio.Future[None]]] = []
        self._seq = 0

    @property
    def waiting(self) -> int:
        return sum(1 for *_, f in self._waiters if not f.done())

    def position(self, kind: str = "chat") -> int:
        """1-based place in line a new request of this kind would get (0 = runs now)."""
        if self.active < self.max and not self._waiters:
            return 0
        prio = PRIORITY.get(kind, 2)
        return 1 + sum(1 for p, *_ in self._waiters if p <= prio)

    async def acquire(self, kind: str = "chat") -> bool:
        if self.active < self.max and not self._waiters:
            self.active += 1
            return True
        fut: asyncio.Future[None] = asyncio.get_running_loop().create_future()
        self._seq += 1
        entry = (PRIORITY.get(kind, 2), self._seq, fut)
        heapq.heappush(self._waiters, entry)
        try:
            await asyncio.wait_for(asyncio.shield(fut), self.timeouts.get(kind, self.timeout))
            return True
        except TimeoutError:
            if fut.done():  # granted at the last moment: keep it
                return True
            fut.cancel()
            self._waiters.remove(entry)
            heapq.heapify(self._waiters)
            return False

    def release(self) -> None:
        while self._waiters:
            _, _, fut = heapq.heappop(self._waiters)
            if not fut.done():
                fut.set_result(None)  # hand the slot over: `active` stays the same
                return
        self.active -= 1
