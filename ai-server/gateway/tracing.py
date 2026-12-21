"""Optional OpenTelemetry tracing to Arize Phoenix using OpenInference attribute names.

Enabled only when PHOENIX_COLLECTOR_ENDPOINT is set, e.g. http://localhost:6006/v1/traces
Run Phoenix locally with:  uvx arize-phoenix serve
"""

from __future__ import annotations

import json
from contextlib import contextmanager
from typing import Any

from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor

_tracer: trace.Tracer | None = None


def setup(endpoint: str) -> None:
    global _tracer
    if not endpoint:
        return
    provider = TracerProvider(resource=Resource.create({"service.name": "portfolio-ai-gateway", "openinference.project.name": "portfolio-twin"}))
    provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=endpoint)))
    trace.set_tracer_provider(provider)
    _tracer = trace.get_tracer("portfolio-ai-gateway")


def _value(v: Any) -> Any:
    return v if isinstance(v, (str, int, float, bool)) else json.dumps(v, default=str)[:8000]


@contextmanager
def span(name: str, kind: str, **attrs: Any):
    """kind: CHAIN | RETRIEVER | GUARDRAIL | LLM (OpenInference span kinds)."""
    if _tracer is None:
        yield None
        return
    with _tracer.start_as_current_span(name) as s:
        s.set_attribute("openinference.span.kind", kind)
        for k, v in attrs.items():
            if v is not None:
                s.set_attribute(k, _value(v))
        yield s
