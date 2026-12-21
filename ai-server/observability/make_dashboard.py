"""Generate grafana/dashboards/portfolio.json (edit here, then: uv run python observability/make_dashboard.py).

Layout: headline numbers first, then latency and queue, GPU, visitor activity, background work.
One unit per panel (no dual axes); series colours follow a fixed categorical order, and red/green
are kept for status thresholds only.
"""

from __future__ import annotations

import json
from pathlib import Path

OUT = Path(__file__).with_name("grafana") / "dashboards" / "portfolio.json"
DS = {"type": "prometheus", "uid": "prometheus"}
# Categorical order (dark theme steps), never cycled
PALETTE = [
    "#338ced",
    "#e76624",
    "#00a888",
    "#d28e05",
    "#e24d8b",
    "#0aac23",
    "#9887ef",
    "#eb6263",
]
GOOD, WARN, BAD = "#0aac23", "#d28e05", "#eb6263"
EVENTS = [
    "chat_turns",
    "voice_calls",
    "sql_questions",
    "agent_runs",
    "test_runs",
    "vision_runs",
    "architect_briefs",
    "fit_checks",
]

_id = iter(range(1, 1000))


def q(expr: str, legend: str = "", ref: str = "A", **extra) -> dict:
    return {
        "datasource": DS,
        "expr": expr,
        "legendFormat": legend or "__auto",
        "refId": ref,
        **extra,
    }


def quantile(p: float, metric: str, window: str = "15m") -> str:
    return f"histogram_quantile({p}, sum by (le) (rate({metric}_bucket[{window}])))"


def fixed(name: str, color: str) -> dict:
    return {
        "matcher": {"id": "byName", "options": name},
        "properties": [
            {"id": "color", "value": {"mode": "fixed", "fixedColor": color}}
        ],
    }


def stat(
    title: str,
    targets: list[dict],
    x: int,
    y: int,
    w: int = 4,
    h: int = 4,
    unit: str = "none",
    thresholds=None,
    decimals=None,
    **opts,
) -> dict:
    return {
        "id": next(_id),
        "type": "stat",
        "title": title,
        "datasource": DS,
        "gridPos": {"x": x, "y": y, "w": w, "h": h},
        "targets": targets,
        "fieldConfig": {
            "defaults": {
                "unit": unit,
                **({"decimals": decimals} if decimals is not None else {}),
                "color": {
                    "mode": "thresholds" if thresholds else "fixed",
                    "fixedColor": PALETTE[0],
                },
                "thresholds": {
                    "mode": "absolute",
                    "steps": thresholds or [{"color": PALETTE[0], "value": None}],
                },
                "mappings": opts.pop("mappings", []),
                **({"noValue": opts.pop("no_value")} if "no_value" in opts else {}),
            },
            "overrides": [],
        },
        "options": {
            "reduceOptions": {"calcs": ["lastNotNull"], "fields": "", "values": False},
            "colorMode": "value",
            "graphMode": opts.pop("graph", "none"),
            "textMode": opts.pop("text", "value"),
            "justifyMode": "center",
            "wideLayout": True,
        },
        **opts,
    }


def series(
    title: str,
    targets: list[dict],
    x: int,
    y: int,
    w: int = 12,
    h: int = 8,
    unit: str = "none",
    colors=None,
    stack=False,
    bars=False,
    **defaults,
) -> dict:
    names = colors or []
    return {
        "id": next(_id),
        "type": "timeseries",
        "title": title,
        "datasource": DS,
        "gridPos": {"x": x, "y": y, "w": w, "h": h},
        "targets": targets,
        "fieldConfig": {
            "defaults": {
                "unit": unit,
                "color": {"mode": "palette-classic"},
                "custom": {
                    "drawStyle": "bars" if bars else "line",
                    "lineWidth": 2,
                    "fillOpacity": 70 if bars else 0,
                    "pointSize": 8,
                    "showPoints": "never",
                    "spanNulls": True,
                    "stacking": {"mode": "normal" if stack else "none", "group": "A"},
                    "axisSoftMin": 0,
                    "gradientMode": "none",
                    "barAlignment": 0,
                },
                **defaults,
            },
            "overrides": [
                fixed(n, PALETTE[i % len(PALETTE)]) for i, n in enumerate(names)
            ],
        },
        "options": {
            "legend": {
                "displayMode": "list",
                "placement": "bottom",
                "showLegend": len(targets) > 1 or stack,
            },
            "tooltip": {"mode": "multi", "sort": "none"},
        },
    }


def row(title: str, y: int) -> dict:
    return {
        "id": next(_id),
        "type": "row",
        "title": title,
        "collapsed": False,
        "gridPos": {"x": 0, "y": y, "w": 24, "h": 1},
        "panels": [],
    }


panels = [
    row("Right now", 0),
    stat(
        "Gateway",
        [q('max(up{job="gateway"}) or vector(0)')],
        0,
        1,
        mappings=[
            {
                "type": "value",
                "options": {
                    "0": {"text": "Down", "color": BAD},
                    "1": {"text": "Online", "color": GOOD},
                },
            }
        ],
        thresholds=[{"color": BAD, "value": None}, {"color": GOOD, "value": 1}],
    ),
    stat(
        "First token p50",
        [q(quantile(0.5, "portfolio_first_token_ms"))],
        4,
        1,
        unit="ms",
        decimals=0,
        description="Median time to the first token over the last 15 minutes, once a chat reaches the GPU.",
    ),
    stat(
        "Tokens/s p50",
        [q(quantile(0.5, "portfolio_tokens_per_second"))],
        8,
        1,
        decimals=0,
        description="Median generation speed over the last 15 minutes.",
    ),
    stat(
        "Queue wait p95",
        [q(quantile(0.95, "portfolio_queue_wait_ms"))],
        12,
        1,
        unit="ms",
        decimals=0,
        thresholds=[
            {"color": GOOD, "value": None},
            {"color": WARN, "value": 5000},
            {"color": BAD, "value": 20000},
        ],
        description="95th percentile time a chat waited for a free GPU slot, last 15 minutes.",
    ),
    stat(
        "Model in VRAM",
        [q("portfolio_model_mode == 1", "{{chat_model}}")],
        16,
        1,
        text="name",
    ),
    stat(
        "Twin evals passed",
        [q("portfolio_evals_passed_ratio")],
        20,
        1,
        unit="percentunit",
        decimals=0,
        thresholds=[
            {"color": BAD, "value": None},
            {"color": WARN, "value": 0.8},
            {"color": GOOD, "value": 0.9},
        ],
    ),
    row("Latency and queue", 5),
    series(
        "Time to first token",
        [
            q(quantile(0.5, "portfolio_first_token_ms", "5m"), "p50"),
            q(quantile(0.95, "portfolio_first_token_ms", "5m"), "p95", "B"),
        ],
        0,
        6,
        unit="ms",
        colors=["p50", "p95"],
    ),
    series(
        "Time waiting for the GPU",
        [
            q(quantile(0.5, "portfolio_queue_wait_ms", "5m"), "p50"),
            q(quantile(0.95, "portfolio_queue_wait_ms", "5m"), "p95", "B"),
        ],
        12,
        6,
        unit="ms",
        colors=["p50", "p95"],
    ),
    series(
        "Generations on the GPU",
        [
            q("portfolio_queue_active", "running"),
            q("portfolio_queue_waiting", "waiting", "B"),
            q("portfolio_voice_sessions", "voice calls", "C"),
        ],
        0,
        14,
        unit="none",
        colors=["running", "waiting", "voice calls"],
        decimals=0,
    ),
    series(
        "Generation speed (p50)",
        [q(quantile(0.5, "portfolio_tokens_per_second", "5m"), "tokens/s")],
        12,
        14,
        w=6,
        colors=["tokens/s"],
    ),
    series(
        "Voice reply time (p50)",
        [
            q(
                quantile(0.5, "portfolio_voice_reply_ms", "5m"),
                "end of speech → first audio",
            )
        ],
        18,
        14,
        w=6,
        unit="ms",
        colors=["end of speech → first audio"],
    ),
    row("GPU", 22),
    series(
        "VRAM",
        [
            q("portfolio_gpu_vram_used_bytes", "used"),
            q("portfolio_gpu_vram_total_bytes", "total", "B"),
        ],
        0,
        23,
        w=8,
        unit="bytes",
        colors=["used", "total"],
    ),
    series(
        "GPU busy",
        [q("portfolio_gpu_utilization_ratio", "busy")],
        8,
        23,
        w=8,
        unit="percentunit",
        colors=["busy"],
        max=1,
    ),
    series(
        "GPU temperature",
        [q("portfolio_gpu_temperature_celsius", "temperature")],
        16,
        23,
        w=8,
        unit="celsius",
        colors=["temperature"],
    ),
    row("Visitors", 31),
    series(
        "Visitor activity (per 5 min)",
        [
            q(
                f'sum by (event) (increase(portfolio_events_total{{event=~"{"|".join(EVENTS)}"}}[5m]))',
                "{{event}}",
                interval="5m",
            )
        ],
        0,
        32,
        w=16,
        unit="none",
        colors=EVENTS,
        stack=True,
        bars=True,
        decimals=0,
    ),
    stat("Swaps since start", [q("portfolio_model_swaps")], 16, 32, decimals=0),
    stat(
        "Last swap took",
        [q("portfolio_model_swap_last_seconds")],
        20,
        32,
        unit="s",
        decimals=1,
        no_value="none yet",
    ),
    stat(
        "Since last visitor",
        [q("portfolio_idle_seconds")],
        16,
        36,
        unit="s",
        decimals=0,
    ),
    stat("Knowledge chunks", [q("portfolio_index_chunks")], 20, 36, decimals=0),
    row("Background jobs", 40),
    {
        "id": next(_id),
        "type": "table",
        "title": "Idle-time jobs (run only after 10 quiet minutes)",
        "datasource": DS,
        "gridPos": {"x": 0, "y": 41, "w": 24, "h": 6},
        "targets": [
            q(
                "max by (task) (portfolio_job_last_success_timestamp) * 1000",
                "",
                "A",
                format="table",
                instant=True,
            ),
            q(
                "max by (task) (portfolio_job_last_duration_seconds)",
                "",
                "B",
                format="table",
                instant=True,
            ),
            q(
                "max by (task, status) (portfolio_job_last_status == 1)",
                "",
                "C",
                format="table",
                instant=True,
            ),
        ],
        "transformations": [
            {"id": "joinByField", "options": {"byField": "task", "mode": "outer"}},
            {
                "id": "organize",
                "options": {
                    "excludeByName": {
                        "Time": True,
                        "Time 1": True,
                        "Time 2": True,
                        "Time 3": True,
                        "__name__": True,
                        "instance": True,
                        "job": True,
                        "service": True,
                        "Value #C": True,
                    },
                    "renameByName": {
                        "task": "Job",
                        "status": "Last run",
                        "Value #A": "Last success",
                        "Value #B": "Duration",
                    },
                    "indexByName": {
                        "task": 0,
                        "status": 1,
                        "Value #A": 2,
                        "Value #B": 3,
                    },
                },
            },
        ],
        "fieldConfig": {
            "defaults": {"custom": {"align": "auto"}},
            "overrides": [
                {
                    "matcher": {"id": "byName", "options": "Last success"},
                    "properties": [{"id": "unit", "value": "dateTimeFromNow"}],
                },
                {
                    "matcher": {"id": "byName", "options": "Duration"},
                    "properties": [
                        {"id": "unit", "value": "s"},
                        {"id": "decimals", "value": 1},
                    ],
                },
                {
                    "matcher": {"id": "byName", "options": "Last run"},
                    "properties": [
                        {"id": "custom.cellOptions", "value": {"type": "color-text"}},
                        {
                            "id": "mappings",
                            "value": [
                                {
                                    "type": "value",
                                    "options": {
                                        "ok": {"text": "✓ ok", "color": GOOD},
                                        "preempted": {
                                            "text": "⏸ paused for a visitor",
                                            "color": WARN,
                                        },
                                        "error": {"text": "✕ error", "color": BAD},
                                    },
                                }
                            ],
                        },
                    ],
                },
            ],
        },
        "options": {"showHeader": True, "cellHeight": "sm"},
    },
]

dashboard = {
    "uid": "portfolio-gateway",
    "title": "Portfolio AI gateway",
    "description": "Local AI gateway on one 16 GB GPU: latency, queue, VRAM, visitor activity and background jobs.",
    "tags": ["portfolio", "ai", "gpu"],
    "timezone": "browser",
    "editable": False,
    "graphTooltip": 1,
    "refresh": "30s",
    "time": {"from": "now-6h", "to": "now"},
    "schemaVersion": 41,
    "version": 1,
    "panels": panels,
}

OUT.write_text(
    json.dumps(dashboard, indent=2, ensure_ascii=False) + "\n",
    encoding="utf-8",
    newline="\n",
)
print(f"wrote {OUT} ({len(panels)} panels)")
