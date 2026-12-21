import asyncio

from gateway.limits import GpuGate


def test_waiters_are_served_by_priority_then_arrival():
    async def run():
        gate = GpuGate(max_concurrent=1, timeout=2)
        assert await gate.acquire("job")  # holds the only slot
        order: list[str] = []

        async def wait(kind: str, name: str):
            assert await gate.acquire(kind)
            order.append(name)
            await asyncio.sleep(0.01)
            gate.release()

        tasks = [asyncio.create_task(wait(k, n)) for k, n in
                 [("job", "job2"), ("lab", "lab1"), ("chat", "chat1"), ("voice", "voice1"), ("chat", "chat2")]]
        await asyncio.sleep(0.05)
        assert gate.waiting == 5 and gate.position("chat") == 4  # behind voice1, chat1, chat2
        gate.release()
        await asyncio.gather(*tasks)
        assert order == ["voice1", "chat1", "chat2", "lab1", "job2"]
        assert gate.active == 0 and gate.waiting == 0

    asyncio.run(run())


def test_timeout_leaves_the_queue_clean():
    async def run():
        gate = GpuGate(max_concurrent=1, timeout=0.05)
        assert await gate.acquire()
        assert not await gate.acquire("lab")  # times out
        assert gate.waiting == 0
        gate.release()
        assert gate.active == 0
        assert await gate.acquire() and gate.active == 1

    asyncio.run(run())
