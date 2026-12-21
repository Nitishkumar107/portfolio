import asyncio

from gateway.limits import GpuGate, RateLimiter


def test_rate_limiter_blocks_after_limit():
    rl = RateLimiter(limit=2, window=60)
    assert rl.allow("a")[0] and rl.allow("a")[0]
    ok, retry = rl.allow("a")
    assert not ok and retry > 0
    assert rl.allow("b")[0]  # other clients unaffected


async def test_gpu_gate_times_out_when_full():
    gate = GpuGate(max_concurrent=1, timeout=0.05)
    assert await gate.acquire()
    assert not await gate.acquire()
    gate.release()
    assert await gate.acquire()
    assert gate.active == 1 and gate.waiting == 0


async def test_gpu_gate_queues_until_release():
    gate = GpuGate(max_concurrent=1, timeout=1)
    await gate.acquire()
    waiter = asyncio.create_task(gate.acquire())
    await asyncio.sleep(0.01)
    assert gate.waiting == 1
    gate.release()
    assert await waiter
