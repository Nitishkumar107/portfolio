"""On-demand model swap: never unloads under a running answer, hands chat to the fallback, returns."""

import asyncio

import pytest

from gateway.limits import GpuGate
from gateway.models import ModelManager


class FakeOllama:
    """Just enough of /api/generate and /api/ps to watch loads and unloads."""

    def __init__(self, loaded):
        self.loaded = set(loaded)
        self.calls = []

    async def post(self, url, json, timeout=None):
        self.calls.append((json["model"], json["keep_alive"]))
        if json["keep_alive"] == 0:
            self.loaded.discard(json["model"])
        else:
            self.loaded.add(json["model"])
        return _Res({})

    async def get(self, url, timeout=None):
        return _Res({"models": [{"name": f"{m}:latest"} for m in self.loaded]})


class _Res:
    def __init__(self, body):
        self.body = body

    def json(self):
        return self.body

    def raise_for_status(self):
        pass


def manager(ollama, gate=None, **kw):
    chat = []
    mgr = ModelManager(
        gate=gate or GpuGate(1, 5.0),
        client=lambda: ollama,
        ollama_url="http://ollama",
        models={"standard": "portfolio-chat", "vision": "portfolio-vision"},
        on_change=chat.append,
        **kw,
    )
    return mgr, chat


async def test_swap_unloads_then_loads_and_moves_chat():
    ollama = FakeOllama({"portfolio-chat", "portfolio-guard"})
    mgr, chat = manager(ollama)
    seconds = await mgr.ensure("vision")
    assert seconds is not None
    assert ollama.calls == [("portfolio-chat", 0), ("portfolio-vision", -1)]
    assert ollama.loaded == {"portfolio-vision", "portfolio-guard"}
    assert chat == ["portfolio-vision"] and mgr.chat_model == "portfolio-vision"
    assert await mgr.ensure("vision") is None  # already there: no second swap
    assert len(ollama.calls) == 2


async def test_swap_waits_for_the_running_answer():
    gate = GpuGate(1, 5.0)
    ollama = FakeOllama({"portfolio-chat"})
    mgr, _ = manager(ollama, gate)
    assert await gate.acquire("chat")  # a visitor's answer is streaming
    swap = asyncio.create_task(mgr.ensure("vision"))
    await asyncio.sleep(0.05)
    assert ollama.calls == [] and mgr.mode == "standard"
    gate.release()
    await swap
    assert mgr.mode == "vision" and gate.active == 0


async def test_swap_gives_up_when_the_gpu_stays_busy():
    gate = GpuGate(1, 5.0, {"lab": 0.05})
    mgr, _ = manager(FakeOllama({"portfolio-chat"}), gate)
    assert await gate.acquire("chat")
    with pytest.raises(TimeoutError):
        await mgr.ensure("vision", "lab")
    assert mgr.mode == "standard" and mgr.swapping is None
    gate.release()
    assert gate.active == 0


async def test_concurrent_requests_swap_once():
    ollama = FakeOllama({"portfolio-chat"})
    mgr, _ = manager(ollama)
    results = await asyncio.gather(*(mgr.ensure("vision") for _ in range(3)))
    assert sum(r is not None for r in results) == 1
    assert ollama.calls.count(("portfolio-vision", -1)) == 1


async def test_returns_to_standard_after_hold_only_when_quiet():
    gate = GpuGate(1, 5.0)
    mgr, chat = manager(FakeOllama({"portfolio-chat"}), gate, hold_s=0.0)
    await mgr.ensure("vision")
    assert await gate.acquire("chat")
    assert not mgr.should_return()  # an answer is running on the fallback
    gate.release()
    assert mgr.should_return()
    await mgr.ensure("standard", "job")
    assert mgr.mode == "standard" and chat[-1] == "portfolio-chat"
    assert mgr.snapshot()["swaps"] == 2


async def test_pin_keeps_models_loaded_forever():
    ollama = FakeOllama({"portfolio-chat"})
    mgr, _ = manager(ollama)
    await mgr.pin([mgr.chat_model])
    assert ollama.calls == [("portfolio-chat", -1)]
