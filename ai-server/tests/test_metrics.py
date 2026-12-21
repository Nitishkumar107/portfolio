"""Prometheus exposition: the Grafana dashboard's series exist and hold the right values."""

from prometheus_client import generate_latest

from gateway.metrics import Metrics, StateCollector


def state(**kw):
    base = {
        "gpu": {"name": "RTX", "vram_used_gb": 12.0, "vram_total_gb": 16.0, "utilization_pct": 40, "temperature_c": 55},
        "queue_active": 1,
        "queue_waiting": 2,
        "queue_slots": 1,
        "voice_sessions": 0,
        "index_chunks": 82,
        "idle_for_s": 30,
        "uptime_s": 100,
        "mode": "vision",
        "modes": {"standard": "qwen3:14b", "vision": "qwen3-vl:8b-instruct"},
        "swaps": 3,
        "last_swap_s": 6.8,
        "jobs": [
            {"name": "evals", "last_ok": 1_800_000_000.0, "last_status": "ok", "duration_s": 30.0},
            {"name": "warm_lab", "last_ok": None, "last_status": "preempted", "duration_s": None},
        ],
        "evals": {"passed": 14, "total": 15},
    }
    return {**base, **kw}


def scrape(m: Metrics, st: dict) -> str:
    m.registry.register(StateCollector(lambda: st))
    return generate_latest(m.registry).decode()


def test_events_and_latencies_are_exported():
    m = Metrics()
    m.count("chat_turns")
    m.count("chat_turns")
    m.count("vision_runs")
    m.record_generation(420.0, 200, 4.0)
    m.observe_queue_wait(0)
    m.observe_voice_reply(900)
    text = scrape(m, state())
    assert 'portfolio_events_total{event="chat_turns"} 2.0' in text
    assert 'portfolio_events_total{event="vision_runs"} 1.0' in text
    assert 'portfolio_events_total{event="fit_checks"} 0.0' in text  # exists before its first event
    assert 'portfolio_first_token_ms_bucket{le="500.0"} 1.0' in text
    assert 'portfolio_tokens_per_second_bucket{le="50.0"} 1.0' in text
    assert 'portfolio_queue_wait_ms_bucket{le="0.0"} 1.0' in text
    assert "portfolio_voice_reply_ms_count 1.0" in text
    # the stats page windows still fill
    assert list(m.queue_wait_ms) == [0] and list(m.voice_reply_ms) == [900]


def test_live_state_gauges():
    text = scrape(Metrics(), state())
    assert "portfolio_gpu_vram_used_bytes 1.2884901888e+10" in text
    assert "portfolio_gpu_utilization_ratio 0.4" in text
    assert "portfolio_queue_waiting 2.0" in text
    assert 'portfolio_model_mode{chat_model="qwen3-vl:8b-instruct",mode="vision"} 1.0' in text
    assert 'portfolio_model_mode{chat_model="qwen3:14b",mode="standard"} 0.0' in text
    assert "portfolio_model_swap_last_seconds 6.8" in text
    assert 'portfolio_job_last_success_timestamp{task="evals"} 1.8e+09' in text
    assert 'portfolio_job_last_status{status="preempted",task="warm_lab"} 1.0' in text
    assert 'portfolio_job_last_success_timestamp{task="warm_lab"}' not in text
    assert "portfolio_evals_passed_ratio 0.9333333333333333" in text


def test_missing_gpu_and_idle_gpu_are_handled():
    text = scrape(Metrics(), state(gpu=None, last_swap_s=None, evals=None))
    assert "portfolio_gpu_" not in text
    assert "portfolio_model_swap_last_seconds" not in text
    idle = scrape(Metrics(), state(gpu={"vram_used_gb": 3.0, "vram_total_gb": 16.0, "utilization_pct": 0, "temperature_c": 40}))
    assert "portfolio_gpu_utilization_ratio 0.0" in idle
