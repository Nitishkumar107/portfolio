import asyncio
import time

from gateway.jobs import Job, Preempted, Scheduler


def make(tmp_path, jobs, **kw):
    return Scheduler(jobs, tmp_path / "jobs.json", idle_after_s=0, tick_s=0.01, **kw)


async def test_due_picks_the_most_overdue(tmp_path):
    async def noop(ctx):
        return {}

    s = make(tmp_path, [Job("a", "A", 100, noop), Job("b", "B", 10, noop)])
    now = time.time()
    s.state = {"a": {"last_ok": now - 150}, "b": {"last_ok": now - 200}}
    assert s.due(now).name == "b"  # 190 s late beats 50 s late
    s.state = {"a": {"last_ok": now}, "b": {"last_ok": now}}
    assert s.due(now) is None


async def test_job_records_result_and_survives_restart(tmp_path):
    async def ok(ctx):
        ctx.checkpoint("step 1")
        return {"done": 3}

    s = make(tmp_path, [Job("ok", "OK", 60, ok)])
    st = await s.run_job("ok")
    assert st["last_status"] == "ok" and st["summary"] == {"done": 3}
    again = make(tmp_path, [Job("ok", "OK", 60, ok)])
    assert again.state["ok"]["summary"] == {"done": 3} and again.due() is None


async def test_visitor_preempts_at_the_next_checkpoint(tmp_path):
    steps = []

    async def long(ctx):
        for i in range(5):
            ctx.checkpoint(f"item {i}")
            steps.append(i)
            if i == 1:
                s.touch()  # a visitor arrives mid-job
            await asyncio.sleep(0.01)
        return {}

    s = make(tmp_path, [Job("long", "Long", 60, long)])
    await asyncio.sleep(0.01)
    st = await s.run_job("long")
    assert steps == [0, 1] and st["last_status"] == "preempted" and "item 2" in st["error"]
    assert s.due().name == "long"  # still due: retried in the next quiet window
    forced = await s.run_job("long", force=True)  # manual runs ignore visitors
    assert forced["last_status"] == "ok"


async def test_errors_are_contained(tmp_path):
    async def boom(ctx):
        raise RuntimeError("sanity down")

    s = make(tmp_path, [Job("boom", "Boom", 60, boom)])
    st = await s.run_job("boom")
    assert st["last_status"] == "error" and "sanity down" in st["error"] and s.running is None


async def test_loop_waits_for_quiet_and_no_voice(tmp_path):
    ran = []

    async def job(ctx):
        ran.append(1)
        return {}

    voice = {"on": True}
    s = Scheduler([Job("j", "J", 3600, job)], tmp_path / "jobs.json", idle_after_s=0.05, tick_s=0.01,
                  voice_active=lambda: voice["on"])
    task = asyncio.create_task(s.loop())
    await asyncio.sleep(0.15)
    assert not ran  # a voice call is live
    voice["on"] = False
    s.touch()
    await asyncio.sleep(0.02)
    assert not ran  # not quiet long enough yet
    await asyncio.sleep(0.15)
    task.cancel()
    assert ran == [1]


def test_preempted_is_raised_by_checkpoint(tmp_path):
    async def noop(ctx):
        return {}

    s = make(tmp_path, [Job("j", "J", 1, noop)])
    from gateway.jobs import JobContext

    ctx = JobContext(s, s.jobs["j"], force=False)
    s.last_activity = ctx.started + 1
    try:
        ctx.checkpoint("x")
    except Preempted:
        return
    raise AssertionError("expected Preempted")


async def test_a_job_whose_output_is_gone_is_due_again(tmp_path):
    async def noop(ctx):
        return {}

    cache = {}
    s = make(tmp_path, [Job("warm", "Warm", 3600, noop, ready=lambda: bool(cache))])
    s.state = {"warm": {"last_ok": time.time()}}
    assert s.due().name == "warm"  # ran recently, but the cache is empty (restart)
    cache["x"] = 1
    assert s.due() is None
