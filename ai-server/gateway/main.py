"""Portfolio AI gateway.

Endpoints
  GET  /health                 public: models, index and queue status (for the status pill)
  POST /v1/context             guard + hybrid retrieval in parallel for one user message
  POST /v1/chat/completions    OpenAI-compatible streaming chat over Ollama (thinking off)
  POST /v1/ingest              rebuild the search index from Sanity

Everything except /health needs  Authorization: Bearer <GATEWAY_KEY>.
Callers pass the end user's IP in X-Client-IP for rate limiting.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import statistics
import time
from contextlib import asynccontextmanager

import httpx
import yaml
from fastapi import Depends, FastAPI, Header, HTTPException, Request, WebSocket
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest
from pydantic import BaseModel, Field

from . import (
    guard,
    jobs,
    lab_agent,
    lab_sql,
    lab_testagent,
    lab_vision,
    matcher,
    models,
    scoper,
    studio,
    tour,
    tracing,
)
from .config import ROOT, get_settings
from .limits import GpuGate, RateLimiter
from .metrics import Metrics, StateCollector
from .persona import build_system_prompt, group_docs
from .rag import Index
from .voice.token import TokenVerifier

log = logging.getLogger("gateway")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

settings = get_settings()
index = Index(settings)
gate = GpuGate(
    settings.max_concurrent_chats,
    settings.queue_timeout_s,
    {"lab": settings.lab_queue_timeout_s, "job": 600.0, "voice": 15.0},
)
metrics = Metrics()
limiter = RateLimiter(settings.rate_limit_requests, settings.rate_limit_window_s)
http: httpx.AsyncClient  # created in lifespan
agent: lab_agent.Agent  # created in lifespan (needs the sample DB)
test_runner = lab_testagent.Runner(settings.lab_browser_channel)  # browser starts on the first run


def _set_chat_model(model: str) -> None:
    settings.runtime_models["chat"] = model  # every caller asks settings.model_for("chat")


# Model names are the derived ones once _create_runtime_models has run (see _warm_up)
model_mgr = models.ModelManager(
    gate=gate,
    client=lambda: http,
    ollama_url=settings.ollama_url,
    models={"standard": settings.chat_model, "vision": settings.vision_model},
    hold_s=settings.vision_hold_s,
    on_change=_set_chat_model,
)
BASE_MODEL = {"standard": settings.chat_model, "vision": settings.vision_model}

# ---------- voice (optional) ----------
voice: dict = {"status": "off", "engines": None, "sessions": 0, "error": None}
voice_tokens = TokenVerifier(settings.gateway_key)


def _load_voice_engines():
    """Blocking: load VAD + Whisper + Kokoro. Runs in a thread at startup."""
    from .voice.session import VoiceEngines
    from .voice.stt import Stt
    from .voice.tts import Tts
    from .voice.vad import SileroVad

    for path in (settings.vad_model_path, settings.tts_model_path, settings.tts_voices_path):
        if not path.exists():
            raise FileNotFoundError(f"{path.name} missing: run  uv run python -m gateway.voice.download")
    return VoiceEngines(
        vad=SileroVad(str(settings.vad_model_path)),
        stt=Stt(settings.whisper_model, settings.whisper_device, settings.whisper_compute_type),
        tts=Tts(
            str(settings.tts_model_path),
            str(settings.tts_voices_path),
            settings.tts_voice_en,
            settings.tts_voice_hi,
            settings.tts_speed,
        ),
    )


def _hotwords() -> str | None:
    """Proper nouns from the site content, so Whisper spells names, companies and tech right."""
    terms: list[str] = []
    if index.profile.get("name"):
        terms.append(index.profile["name"])
    for c in index.chunks:
        if c.doc_type == "experience" and " at " in c.title:
            terms.append(c.title.rsplit(" at ", 1)[1])
    skills = next((c.text for c in index.chunks if c.doc_type == "skills"), "")
    for line in skills.splitlines()[1:]:
        terms += [t.strip() for t in line.split(":", 1)[-1].split(",")]
    seen: dict[str, None] = {}
    for t in terms:
        if t and any(ch.isupper() or ch.isdigit() for ch in t):  # proper nouns / acronyms only
            seen.setdefault(t, None)
    return ", ".join(list(seen)[:40]) or None


async def _create_runtime_models() -> None:
    """Derive fixed-context models (portfolio-chat, portfolio-guard) from the configured base models.

    Cheap: Ollama reuses the base weights, only a small manifest is written. On failure we fall
    back to the base model, which still works but with Ollama's default context size.
    """
    roles = [("chat", settings.chat_num_ctx), ("guard", settings.guard_num_ctx)]
    if settings.model_swap_enabled:
        roles.append(("vision", settings.vision_num_ctx))
    for role, num_ctx in roles:
        base, alias = getattr(settings, f"{role}_model"), f"portfolio-{role}"
        try:
            res = await http.post(
                f"{settings.ollama_url}/api/create",
                json={"model": alias, "from": base, "parameters": {"num_ctx": num_ctx}, "stream": False},
                timeout=120,
            )
            res.raise_for_status()
            settings.runtime_models[role] = alias
            log.info("runtime model %s = %s (num_ctx=%d)", alias, base, num_ctx)
        except Exception as exc:  # noqa: BLE001
            log.warning("could not create %s from %s, using base model: %s", alias, base, exc)


async def _warm_up() -> None:
    """Load the hot-set models into VRAM and keep them there (keep_alive=-1)."""
    await _create_runtime_models()
    model_mgr.models.update(standard=settings.model_for("chat"), vision=settings.model_for("vision"))
    # A restart during vision mode leaves the vision model in VRAM: free it before loading the 14B
    try:
        await http.post(f"{settings.ollama_url}/api/generate", json={"model": settings.model_for("vision"), "keep_alive": 0}, timeout=60)
    except Exception as exc:  # noqa: BLE001
        log.debug("vision unload at startup: %s", exc)
    # Chat model first: with OLLAMA_NUM_PARALLEL=2 Ollama's memory estimate for the 14B is high
    # enough that loading it last evicts the small models; loaded after it, they fit beside it.
    for model, path, body in (
        (settings.model_for("chat"), "/api/chat", {"messages": [{"role": "user", "content": "hi"}], "stream": False, "think": False, "options": {"num_predict": 1}}),
        (settings.model_for("embed"), "/api/embed", {"input": "warm up"}),
        (settings.model_for("guard"), "/api/chat", {"messages": [{"role": "user", "content": "hi"}], "stream": False}),
    ):
        try:
            await http.post(f"{settings.ollama_url}{path}", json={"model": model, "keep_alive": -1, **body}, timeout=300)
            log.info("warm: %s loaded", model)
        except Exception as exc:  # noqa: BLE001
            log.warning("warm: %s failed: %s", model, exc)


@asynccontextmanager
async def lifespan(_: FastAPI):
    global http
    if not settings.gateway_key:
        log.warning("GATEWAY_KEY is not set: all protected endpoints will refuse requests")
    tracing.setup(settings.phoenix_collector_endpoint)
    http = httpx.AsyncClient(timeout=httpx.Timeout(300, connect=5))
    index.load()
    log.info("index: %d chunks loaded", len(index.chunks))
    await asyncio.to_thread(lab_sql.ensure_db)
    global agent
    agent = await asyncio.to_thread(lab_agent.Agent, settings)

    async def background() -> None:
        await _warm_up()
        # Always refresh on start: content may have changed while this machine was off.
        # Cheap, because only chunks whose text hash changed are re-embedded.
        try:
            log.info("ingest: %s", await index.rebuild(http))
        except Exception as exc:  # noqa: BLE001
            log.error("startup ingest failed, serving the saved index: %s", exc)
        if settings.voice_enabled:
            voice["status"] = "loading"
            try:
                started = time.perf_counter()
                voice["engines"] = await asyncio.to_thread(_load_voice_engines)
                voice["engines"].stt.hotwords = _hotwords()
                voice["status"] = "ready"
                log.info("voice ready in %.1fs", time.perf_counter() - started)
                for persona in tour.PERSONAS:  # pre-render so the first visitor doesn't wait
                    try:
                        await _tour(persona)
                    except Exception as exc:  # noqa: BLE001
                        log.warning("tour %s not pre-rendered: %s", persona, exc)
            except Exception as exc:  # noqa: BLE001  (e.g. voice extra not installed)
                voice["status"], voice["error"] = "unavailable", str(exc)
                log.warning("voice unavailable: %s", exc)

    task = asyncio.create_task(background())
    idle_task = asyncio.create_task(scheduler.loop())
    model_task = asyncio.create_task(model_mgr.loop(list))
    yield
    model_task.cancel()
    idle_task.cancel()
    task.cancel()
    await test_runner.close()
    await http.aclose()


app = FastAPI(title="Portfolio AI Gateway", lifespan=lifespan)

_INTERNAL_CALLERS = {"", "server"}  # page builds and other server-side fetches aren't visitors


@app.middleware("http")
async def track_activity(request: Request, call_next):
    """Any visitor request postpones (or pauses) idle-time jobs."""
    path = request.url.path
    visitor = request.headers.get("x-client-ip", "") not in _INTERNAL_CALLERS
    if visitor and ((request.method == "POST" and path.startswith("/v1/")) or path.startswith("/v1/tour")):
        scheduler.touch()
    return await call_next(request)


# ---------- auth / limits ----------
def require_key(authorization: str = Header(default="")) -> None:
    scheme, _, token = authorization.partition(" ")
    if (
        not settings.gateway_key
        or scheme != "Bearer"
        or not hmac.compare_digest(token.strip().encode(), settings.gateway_key.encode())
    ):
        raise HTTPException(status_code=401, detail="unauthorized")


def client_id(request: Request) -> str:
    return request.headers.get("x-client-ip") or (request.client.host if request.client else "unknown")


def rate_limit(request: Request) -> None:
    ok, retry = limiter.allow(client_id(request))
    if not ok:
        raise HTTPException(status_code=429, detail="rate_limited", headers={"Retry-After": str(retry)})


# ---------- health ----------
@app.get("/health")
async def health() -> dict:
    loaded: dict[str, float] = {}
    ollama_ok = True
    try:
        res = await http.get(f"{settings.ollama_url}/api/ps", timeout=3)
        for m in res.json().get("models", []):
            loaded[m["name"]] = round(m.get("size_vram", 0) / 1e9, 2)
    except Exception:  # noqa: BLE001
        ollama_ok = False

    def is_loaded(name: str) -> bool:
        return any(k == name or k.startswith(f"{name}:") or k.split(":")[0] == name for k in loaded)

    models = {
        "chat": {"name": BASE_MODEL[model_mgr.mode], "loaded": is_loaded(settings.model_for("chat")), "mode": model_mgr.mode},
        "guard": {"name": settings.guard_model, "loaded": is_loaded(settings.model_for("guard"))},
        "embed": {"name": settings.embed_model, "loaded": is_loaded(settings.model_for("embed"))},
    }
    ready = ollama_ok and bool(index.chunks)
    return {
        "status": "online" if ready else "degraded",
        "ollama": ollama_ok,
        "models": models,
        "vram_gb": round(sum(loaded.values()), 2),
        "index": {"chunks": len(index.chunks), "updated_at": index.updated_at},
        "queue": {"active": gate.active, "waiting": gate.waiting, "position": gate.position("chat")},
        "voice": {
            "status": voice["status"],
            "sessions": voice["sessions"],
            "max_sessions": settings.voice_max_sessions,
        },
    }


def _prom_state() -> dict:
    idle = scheduler.snapshot()
    swap = model_mgr.snapshot()
    evals = next((j["summary"] for j in idle["jobs"] if j["name"] == "evals" and j.get("summary")), None)
    return {
        "gpu": metrics._gpu,  # refreshed by /metrics just before collecting
        "queue_active": gate.active,
        "queue_waiting": gate.waiting,
        "queue_slots": gate.max,
        "voice_sessions": voice["sessions"],
        "index_chunks": len(index.chunks),
        "idle_for_s": idle["idle_for_s"],
        "uptime_s": int(time.time() - metrics.started),
        "mode": swap["mode"],
        "modes": dict(BASE_MODEL),
        "swaps": swap["swaps"],
        "last_swap_s": (swap["last_swap"] or {}).get("seconds"),
        "jobs": idle["jobs"],
        "evals": evals,
    }


metrics.registry.register(StateCollector(_prom_state))


@app.get("/metrics", dependencies=[Depends(require_key)], include_in_schema=False)
async def prometheus_metrics() -> Response:
    """Prometheus scrape endpoint for the Grafana dashboard (counts and timings only, no visitor data)."""
    await metrics.gpu()
    return Response(generate_latest(metrics.registry), media_type=CONTENT_TYPE_LATEST)


@app.get("/v1/stats", dependencies=[Depends(require_key)])
async def stats() -> dict:
    """Public-safe numbers for the "How this site works" page (no visitor data)."""
    snap = await metrics.snapshot()
    loaded: list[dict] = []
    try:
        res = await http.get(f"{settings.ollama_url}/api/ps", timeout=3)
        loaded = [
            {"name": m["name"], "vram_gb": round(m.get("size_vram", 0) / 1e9, 1)} for m in res.json().get("models", [])
        ]
    except Exception as exc:  # noqa: BLE001
        log.debug("ollama /api/ps unavailable: %s", exc)
    return {
        **snap,
        "loaded_models": loaded,
        "idle": scheduler.snapshot(),
        "models": {"chat": BASE_MODEL[model_mgr.mode], "guard": settings.guard_model, "embed": settings.embed_model},
        "swap": {**model_mgr.snapshot(), "standard": settings.chat_model, "vision": settings.vision_model},
        "queue": {"active": gate.active, "waiting": gate.waiting, "max": gate.max},
        "voice": {"status": voice["status"], "sessions": voice["sessions"], "max": settings.voice_max_sessions},
        "index": {"chunks": len(index.chunks), "updated_at": index.updated_at},
    }


# ---------- context: guard + retrieval ----------
class ContextRequest(BaseModel):
    query: str = Field(min_length=1, max_length=4000)
    k: int | None = Field(default=None, ge=1, le=12)


@app.post("/v1/context", dependencies=[Depends(require_key), Depends(rate_limit)])
async def context(body: ContextRequest) -> dict:
    with tracing.span("context", "CHAIN", **{"input.value": body.query}) as s:
        started = time.perf_counter()
        verdict, sources = await asyncio.gather(
            guard.check(body.query, settings, http),
            index.search(body.query, http, body.k),
        )
        ms = round((time.perf_counter() - started) * 1000)
        with tracing.span("guard", "GUARDRAIL", **{"output.value": verdict}):
            pass
        with tracing.span(
            "retrieve",
            "RETRIEVER",
            **{
                f"retrieval.documents.{i}.document.{f}": v
                for i, d in enumerate(sources)
                for f, v in (("id", d["id"]), ("content", d["text"]), ("score", d["score"]))
            },
        ):
            pass
        if s is not None:
            s.set_attribute("output.value", json.dumps({"safe": verdict["safe"], "sources": [d["id"] for d in sources]}))
    docs = group_docs(sources)
    return {
        **verdict,
        "sources": sources,
        "docs": [{"n": d["n"], "title": d["title"], "url": d["url"]} for d in docs],
        "system": build_system_prompt(index.profile, docs, "text"),
        "ms": ms,
    }


# ---------- chat (OpenAI-compatible) ----------
@app.post("/v1/chat/completions", dependencies=[Depends(require_key), Depends(rate_limit)])
async def chat_completions(request: Request):
    body = await request.json()
    # Pin the model and the knobs that matter; callers can't pick arbitrary models
    body["model"] = settings.model_for("chat")
    body["reasoning_effort"] = "none"  # Qwen3: no hidden thinking, fast first token
    body["max_tokens"] = min(int(body.get("max_tokens") or body.get("max_completion_tokens") or settings.max_tokens), settings.max_tokens)
    body.pop("max_completion_tokens", None)
    stream = bool(body.get("stream"))
    if stream:
        body["stream_options"] = {"include_usage": True}

    metrics.count("chat_turns")
    waited = time.perf_counter()
    if not await gate.acquire("chat"):
        return JSONResponse({"error": {"message": "busy", "type": "queue_timeout"}}, status_code=503, headers={"Retry-After": "10"})

    metrics.observe_queue_wait(round((time.perf_counter() - waited) * 1000))

    url = f"{settings.ollama_url}/v1/chat/completions"
    span_cm = tracing.span(
        "llm",
        "LLM",
        **{"llm.model_name": settings.chat_model, "input.value": body.get("messages", [])[-1:]},
    )
    span = span_cm.__enter__()

    if not stream:
        try:
            res = await http.post(url, json=body)
            data = res.json()
            if span is not None and res.is_success:
                span.set_attribute("output.value", data["choices"][0]["message"].get("content") or "")
            return JSONResponse(data, status_code=res.status_code)
        finally:
            span_cm.__exit__(None, None, None)
            gate.release()

    async def relay():
        started = time.perf_counter()
        first_token_ms = None
        text_parts: list[str] = []
        deltas = 0
        usage: dict = {}
        try:
            async with http.stream("POST", url, json=body) as res:
                if res.status_code >= 400:
                    err = (await res.aread()).decode(errors="replace")
                    log.error("ollama error %s: %s", res.status_code, err[:500])
                    yield f"data: {json.dumps({'error': {'message': 'model_error'}})}\n\n".encode()
                    return
                async for line in res.aiter_lines():
                    if not line:
                        continue
                    if line.startswith("data: ") and line != "data: [DONE]":
                        try:
                            chunk = json.loads(line[6:])
                            usage = chunk.get("usage") or usage  # final chunk (include_usage)
                            for choice in chunk.get("choices") or []:
                                delta = (choice.get("delta") or {}).get("content")
                                if delta:
                                    first_token_ms = first_token_ms or round((time.perf_counter() - started) * 1000)
                                    text_parts.append(delta)
                                    deltas += 1
                        except (AttributeError, json.JSONDecodeError):
                            pass
                    yield f"{line}\n\n".encode()
        finally:
            tokens = usage.get("completion_tokens") if isinstance(usage.get("completion_tokens"), int) else deltas
            gen_s = time.perf_counter() - started - (first_token_ms or 0) / 1000
            metrics.record_generation(first_token_ms, tokens, gen_s)
            if span is not None:
                span.set_attribute("output.value", "".join(text_parts))
                if first_token_ms is not None:
                    span.set_attribute("llm.first_token_ms", first_token_ms)
                for key, attr in (("prompt_tokens", "prompt"), ("completion_tokens", "completion"), ("total_tokens", "total")):
                    if isinstance(usage.get(key), int):
                        span.set_attribute(f"llm.token_count.{attr}", usage[key])
            span_cm.__exit__(None, None, None)
            gate.release()

    return StreamingResponse(relay(), media_type="text/event-stream", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ---------- solution architect (scoper) ----------
class ScopeService(BaseModel):
    slug: str = Field(max_length=120)
    title: str = Field(max_length=200)
    excerpt: str | None = Field(default=None, max_length=600)


class ScopeRequest(BaseModel):
    intake: dict[str, str] = Field(description="need + answers to the qualifying questions")
    services: list[ScopeService] = Field(min_length=1, max_length=30)


@app.post("/v1/scope", dependencies=[Depends(require_key), Depends(rate_limit)])
async def scope_project(body: ScopeRequest) -> dict:
    metrics.count("architect_briefs")
    need = (body.intake.get("need") or "").strip()
    if not 20 <= len(need) <= 2000:
        raise HTTPException(status_code=422, detail="need must be 20-2000 characters")
    intake = {k[:40]: str(v)[:300] for k, v in body.intake.items() if k != "need"} | {"need": need}
    with tracing.span("scope", "CHAIN", **{"input.value": need}) as s:
        verdict, sources = await asyncio.gather(guard.check(need, settings, http), index.search(need, http, 8))
        if not verdict["safe"]:
            return {"safe": False, "categories": verdict["categories"]}
        work = [d for d in group_docs([x for x in sources if x["doc_type"] == "project"])]
        if not await gate.acquire("lab"):
            raise HTTPException(status_code=503, detail="busy")
        try:
            brief = await scoper.scope(
                intake, [x.model_dump() for x in body.services], work,
                index.profile.get("name") or "the engineer", settings, http,
            )
        except (httpx.HTTPError, json.JSONDecodeError, KeyError) as exc:
            log.error("scope failed: %s", exc)
            raise HTTPException(status_code=502, detail="scope_failed") from exc
        finally:
            gate.release()
        if s is not None:
            s.set_attribute("output.value", json.dumps(brief)[:4000])
    return {"safe": True, "brief": brief}


# ---------- fit matcher (JD matcher + pitch pages) ----------
class MatchRequest(BaseModel):
    text: str = Field(min_length=40, max_length=8000)
    kind: str = Field(default="jd", pattern="^(jd|need)$")
    company: str = Field(default="", max_length=120)


@app.post("/v1/match", dependencies=[Depends(require_key), Depends(rate_limit)])
async def match_fit(body: MatchRequest) -> dict:
    metrics.count("fit_checks")
    text = body.text.strip()
    with tracing.span("match", "CHAIN", **{"input.value": text[:2000]}) as s:
        # the guard and the retrieval only need the start of a long JD
        verdict, sources = await asyncio.gather(guard.check(text[:2000], settings, http), index.search(text[:2000], http, 14))
        if not verdict["safe"]:
            return {"safe": False, "categories": verdict["categories"]}
        docs = group_docs(sources)
        if not await gate.acquire("lab"):
            raise HTTPException(status_code=503, detail="busy")
        try:
            result = await matcher.match(
                text, body.kind, body.company.strip(), index.profile.get("name") or "the engineer", docs, settings, http,
            )
        except (httpx.HTTPError, json.JSONDecodeError, KeyError) as exc:
            log.error("match failed: %s", exc)
            raise HTTPException(status_code=502, detail="match_failed") from exc
        finally:
            gate.release()
        if s is not None:
            s.set_attribute("output.value", json.dumps(result)[:4000])
    return {"safe": True, "match": result}


# ---------- Lab: ask your database (NL2SQL) ----------
class SqlRequest(BaseModel):
    question: str = Field(min_length=5, max_length=300)


@app.get("/v1/lab/sql/schema", dependencies=[Depends(require_key)])
async def lab_sql_schema() -> dict:
    return {
        "tables": await asyncio.to_thread(lab_sql.schema_info),
        "ddl": lab_sql.SCHEMA_DDL,
        "samples": lab_sql.SAMPLE_QUESTIONS,
        "dialects": list(lab_sql.DIALECTS.values()),
    }


sql_cache: dict[str, dict] = {}  # sample question -> answer precomputed by the warm-up job


async def _sql_answer(question: str, kind: str) -> dict:
    if not await gate.acquire(kind):
        raise HTTPException(status_code=503, detail="busy")
    started = time.perf_counter()
    try:
        out = await lab_sql.ask(question, settings, http)
        if out.get("result"):
            out["insight"] = await lab_sql.insight(question, out["result"], out["chart"], settings, http)
    finally:
        gate.release()
    out["total_ms"] = round((time.perf_counter() - started) * 1000)
    return out


@app.post("/v1/lab/sql", dependencies=[Depends(require_key), Depends(rate_limit)])
async def lab_sql_ask(body: SqlRequest) -> dict:
    metrics.count("sql_questions")
    question = body.question.strip()
    with tracing.span("lab_sql", "CHAIN", **{"input.value": question}) as s:
        verdict = await guard.check(question, settings, http)
        if not verdict["safe"]:
            return {"safe": False, "categories": verdict["categories"]}
        cached = sql_cache.get(question)
        if cached is not None:  # a sample question answered while the site was idle
            out = cached
        else:
            try:
                out = await _sql_answer(question, "lab")
            except (httpx.HTTPError, json.JSONDecodeError, KeyError) as exc:
                log.error("lab sql failed: %s", exc)
                raise HTTPException(status_code=502, detail="sql_failed") from exc
        if s is not None:
            s.set_attribute("output.value", out.get("sql") or out.get("reason") or "")
    return {"safe": True, **out}


# ---------- Lab: governed agent ----------
class AgentMessage(BaseModel):
    session_id: str | None = Field(default=None, max_length=64)
    message: str = Field(min_length=2, max_length=500)


class AgentDecision(BaseModel):
    session_id: str = Field(max_length=64)
    approve: bool


@app.get("/v1/lab/agent/policy", dependencies=[Depends(require_key)])
async def lab_agent_policy() -> dict:
    return {
        "policy": agent.policy.text,
        "tickets": [{k: t[k] for k in ("id", "subject", "text")} for t in agent.tickets],
        "samples": lab_agent.SAMPLES,
        "tools": [
            {"name": n, "description": d, "risk": (agent.policy.tools.get(n) or {}).get("risk", "unknown")}
            for n, d, _, _ in lab_agent.TOOL_SPECS
        ],
    }


async def _agent_step(run) -> dict:
    if not await gate.acquire("lab"):
        raise HTTPException(status_code=503, detail="busy")
    try:
        return await run()
    except (httpx.HTTPError, KeyError) as exc:
        log.error("lab agent failed: %s", exc)
        raise HTTPException(status_code=502, detail="agent_failed") from exc
    finally:
        gate.release()


@app.post("/v1/lab/agent", dependencies=[Depends(require_key), Depends(rate_limit)])
async def lab_agent_message(body: AgentMessage) -> dict:
    metrics.count("agent_runs")
    text = body.message.strip()
    with tracing.span("lab_agent", "AGENT", **{"input.value": text}):
        # the site's own sample prompts skip the guard (the 1B guard has flagged "Handle ticket T-1003")
        if text not in lab_agent.SAMPLES:
            verdict = await guard.check(text, settings, http, lab_agent.GUARD_CONTEXT)
            if not verdict["safe"]:
                return {"safe": False, "categories": verdict["categories"]}
        session = agent.session(body.session_id)
        view = await _agent_step(lambda: agent.message(session, text, http))
    return {"safe": True, **view}


@app.post("/v1/lab/agent/decide", dependencies=[Depends(require_key), Depends(rate_limit)])
async def lab_agent_decide(body: AgentDecision) -> dict:
    session = agent.sessions.get(body.session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="session_expired")
    with tracing.span("lab_agent_decide", "AGENT", **{"input.value": "approve" if body.approve else "reject"}):
        view = await _agent_step(lambda: agent.decide(session, body.approve, http))
    return {"safe": True, **view}


class AuditEntries(BaseModel):
    entries: list[dict] = Field(max_length=400)


@app.post("/v1/lab/agent/verify", dependencies=[Depends(require_key), Depends(rate_limit)])
async def lab_agent_verify(body: AuditEntries) -> dict:
    """Re-check a (possibly edited) audit log: the page's "try tampering" button uses this."""
    return {"broken_at": lab_agent.AuditLog.verify(body.entries)}


# ---------- Lab: self-healing test agent ----------
class TestRunRequest(BaseModel):
    version: str = Field(pattern="^v[123]$")
    heal: bool = True


@app.get("/v1/lab/test/info", dependencies=[Depends(require_key)])
async def lab_test_info() -> dict:
    return lab_testagent.info()


async def _heal_llm(prompt: str, schema: dict, kind: str = "lab") -> str:
    """One heal decision; holds a GPU slot only for the model call, not for the browser work."""
    if not await gate.acquire(kind):
        raise HTTPException(status_code=503, detail="busy")
    try:
        res = await http.post(
            f"{settings.ollama_url}/api/chat",
            json={
                "model": settings.model_for("chat"),
                "messages": [{"role": "user", "content": prompt}],
                "format": schema,
                "stream": False,
                "think": False,
                "keep_alive": -1,
                "options": {"temperature": 0, "num_predict": 120},
            },
            timeout=60,
        )
        res.raise_for_status()
        return res.json()["message"]["content"]
    finally:
        gate.release()


@app.post("/v1/lab/test", dependencies=[Depends(require_key), Depends(rate_limit)])
async def lab_test_run(body: TestRunRequest):
    """Streams NDJSON: a "start" event, one "step" event per test step, then "done" (or "error")."""
    metrics.count("test_runs")

    async def events():
        try:
            async for event in test_runner.stream(body.version, body.heal, _heal_llm):
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except HTTPException as exc:
            yield json.dumps({"type": "error", "error": "busy" if exc.status_code == 503 else "failed"}) + "\n"
        except Exception as exc:  # noqa: BLE001 - browser missing, crashed, etc.
            log.error("test agent failed: %s", exc)
            yield json.dumps({"type": "error", "error": "failed"}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ---------- Lab: vision (on-demand model swap) ----------
class VisionRequest(BaseModel):
    sample: str | None = Field(None, max_length=40)
    image: str | None = Field(None, max_length=4_300_000)  # base64 of at most 3 MB


@app.get("/v1/lab/vision/info", dependencies=[Depends(require_key)])
async def lab_vision_info() -> dict:
    return {
        **lab_vision.info(),
        "enabled": settings.model_swap_enabled,
        "swap": {**model_mgr.snapshot(), "standard": settings.chat_model, "vision": settings.vision_model},
    }


@app.get("/v1/lab/vision/sample/{sample_id}", dependencies=[Depends(require_key)])
async def lab_vision_sample(sample_id: str):
    try:
        return FileResponse(lab_vision.sample_path(sample_id), media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})
    except KeyError:
        raise HTTPException(404, "Unknown sample") from None


async def _read_invoice(image: bytes) -> dict:
    body = {
        "model": settings.model_for("vision"),
        "messages": [{"role": "user", "content": lab_vision.PROMPT, "images": [base64.b64encode(image).decode()]}],
        "format": lab_vision.SCHEMA,
        "stream": False,
        "think": False,
        "keep_alive": -1,
        "options": {"temperature": 0, "num_predict": 1500},
    }
    if not await gate.acquire("lab"):
        raise HTTPException(503, "busy")
    try:
        res = await http.post(f"{settings.ollama_url}/api/chat", json=body, timeout=180)
        res.raise_for_status()
    finally:
        gate.release()
    return json.loads(res.json()["message"]["content"])


@app.post("/v1/lab/vision", dependencies=[Depends(require_key), Depends(rate_limit)])
async def lab_vision_run(body: VisionRequest):
    """Streams NDJSON: start, swap (loading/done, only if the vision model wasn't loaded), reading, result."""
    if not settings.model_swap_enabled:
        raise HTTPException(503, "Vision Lab is turned off")
    try:
        if body.sample:
            image = lab_vision.sample_image(body.sample)
        elif body.image:
            image = lab_vision.decode_upload(body.image)
        else:
            raise HTTPException(400, "Send a sample id or an image")
    except KeyError:
        raise HTTPException(400, "Unknown sample") from None
    except ValueError as exc:  # binascii.Error is a ValueError too
        raise HTTPException(400, "Use a PNG, JPEG or WebP image up to 3 MB" if "large" not in str(exc) else "Image is larger than 3 MB") from None
    metrics.count("vision_runs")

    async def events():
        def line(event: dict) -> str:
            return json.dumps(event, ensure_ascii=False) + "\n"

        yield line({"type": "start", "mode": model_mgr.mode, "model": settings.vision_model, "sample": body.sample})
        try:
            if model_mgr.mode != "vision":
                yield line({"type": "swap", "status": "loading", "unload": settings.chat_model, "load": settings.vision_model})
                seconds = await model_mgr.ensure("vision", "lab")
                yield line({"type": "swap", "status": "done", "seconds": seconds, "hold_s": settings.vision_hold_s})
            else:
                model_mgr.touch_vision()
            yield line({"type": "reading"})
            started = time.monotonic()
            raw = await _read_invoice(image)
            invoice = lab_vision.clean(raw)
            results = lab_vision.checks(invoice)
            yield line(
                {
                    "type": "result",
                    "invoice": invoice,
                    "checks": results,
                    "summary": lab_vision.summary(invoice, results),
                    "read_s": round(time.monotonic() - started, 1),
                    "model": settings.vision_model,
                }
            )
        except (TimeoutError, HTTPException):
            yield line({"type": "error", "error": "busy"})
        except Exception as exc:  # noqa: BLE001
            log.error("vision lab failed: %s", exc)
            yield line({"type": "error", "error": "failed"})

    return StreamingResponse(events(), media_type="application/x-ndjson", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


# ---------- idle-time jobs ----------
async def job_reindex(ctx: jobs.JobContext) -> dict:
    """Pick up Sanity edits even if a publish webhook was missed, then refresh the tour."""
    before = _content_hash()
    ctx.checkpoint("re-indexing Sanity")
    await index.rebuild(http)
    changed = _content_hash() != before
    if voice["engines"] is not None:
        voice["engines"].stt.hotwords = _hotwords()
        for persona in tour.PERSONAS:  # cached by content hash: a no-op when nothing changed
            ctx.checkpoint(f"tour {persona}")
            await _tour(persona)
    return {"chunks": len(index.chunks), "changed": changed}


_eval_runner = None


def _evals():
    """evals/run.py (cases + grading) loaded as a module: the job uses the same checks as the CLI."""
    global _eval_runner
    if _eval_runner is None:
        import importlib.util

        spec = importlib.util.spec_from_file_location("twin_evals", ROOT / "evals" / "run.py")
        _eval_runner = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_eval_runner)
    return _eval_runner


async def _eval_answer(question: str) -> dict:
    """The site's chat pipeline (guard, retrieval, persona, model) run inside the gateway at job priority."""
    verdict, sources = await asyncio.gather(guard.check(question, settings, http), index.search(question, http, None))
    if not verdict["safe"]:
        return {"text": "I can't help with that one.", "sources": [], "first_s": 0.0, "total_s": 0.0, "error": None}
    docs = group_docs(sources)
    body = {
        "model": settings.model_for("chat"),
        "messages": [
            {"role": "system", "content": build_system_prompt(index.profile, docs, "text")},
            {"role": "user", "content": question},
        ],
        "stream": True, "reasoning_effort": "none", "temperature": 0.3, "max_tokens": 600,
    }
    if not await gate.acquire("job"):
        raise jobs.Preempted("waiting for the GPU")
    started, first, text = time.monotonic(), None, ""
    try:
        async with http.stream("POST", f"{settings.ollama_url}/v1/chat/completions", json=body, timeout=180) as res:
            async for line in res.aiter_lines():
                if not line.startswith("data: {"):
                    continue
                choices = json.loads(line[6:]).get("choices") or [{}]
                delta = (choices[0].get("delta") or {}).get("content") or ""
                if delta:
                    first = first or time.monotonic() - started
                    text += delta
    finally:
        gate.release()
    titles = [d["title"] for d in docs if d.get("url")]
    return {"text": text, "sources": titles, "first_s": first, "total_s": time.monotonic() - started, "error": None}


async def job_evals(ctx: jobs.JobContext) -> dict:
    ev = _evals()
    cases = yaml.safe_load((ROOT / "evals" / "cases.yaml").read_text(encoding="utf-8"))
    failed, firsts = [], []
    for i, case in enumerate(cases, 1):
        ctx.checkpoint(f"case {i}/{len(cases)}")
        out = await _eval_answer(case["q"])
        if ev.grade(case, out):
            failed.append(case["id"])
        if out["first_s"]:
            firsts.append(out["first_s"])
    return {
        "passed": len(cases) - len(failed),
        "total": len(cases),
        "failed": failed,
        "first_token_median_s": round(statistics.median(firsts), 2) if firsts else None,
    }


async def job_warm_lab(ctx: jobs.JobContext) -> dict:
    """Precompute the NL2SQL sample answers and the test agent's heals, so visitors get them instantly."""
    fresh: dict[str, dict] = {}
    for q in lab_sql.SAMPLE_QUESTIONS:
        ctx.checkpoint(f"sql: {q}")
        kept = sql_cache.get(q)
        if kept and time.time() - kept["precomputed_at"] < 6 * 3600:  # done before a pause: keep it
            fresh[q] = kept
            continue
        out = await _sql_answer(q, "job")
        if out.get("result") is not None:
            fresh[q] = {**out, "precomputed_at": time.time()}
    sql_cache.clear()
    sql_cache.update(fresh)
    heals = 0
    for version in ("v2", "v3"):
        async for event in test_runner.stream(version, True, lambda p, sch: _heal_llm(p, sch, "job")):
            ctx.checkpoint(f"test agent {version}")
            if event["type"] == "done":
                heals += sum(1 for st in event["steps"] if st["healed"])
    return {"sql_answers": len(fresh), "test_heals": heals}


scheduler = jobs.Scheduler(
    [
        jobs.Job("reindex", "Content re-index", 6 * 3600, job_reindex),
        jobs.Job("evals", "Twin evals", 24 * 3600, job_evals),
        jobs.Job("warm_lab", "Lab warm-up", 12 * 3600, job_warm_lab, ready=lambda: bool(sql_cache)),
    ],
    ROOT / "data" / "jobs.json",
    idle_after_s=settings.idle_after_s,
    voice_active=lambda: voice["sessions"] > 0,
    enabled=settings.idle_jobs_enabled,
)


@app.get("/v1/jobs", dependencies=[Depends(require_key)])
async def jobs_status() -> dict:
    return {**scheduler.snapshot(), "state": scheduler.state}


@app.post("/v1/jobs/{name}/run", dependencies=[Depends(require_key)])
async def jobs_run(name: str) -> dict:
    """Run a job now (ignores the quiet-time rule and visitors). For the owner and for testing."""
    if name not in scheduler.jobs:
        raise HTTPException(status_code=404, detail="unknown job")
    if scheduler.running:
        raise HTTPException(status_code=409, detail=f"{scheduler.running} is running")
    return await scheduler.run_job(name, force=True)


# ---------- Studio helpers (owner only; the site checks the owner before calling) ----------
class DraftRequest(BaseModel):
    kind: str = Field(pattern="^(project|experience)$")
    notes: str = Field(min_length=40, max_length=12000)


@app.post("/v1/studio/draft", dependencies=[Depends(require_key)])
async def studio_draft(body: DraftRequest) -> dict:
    if not await gate.acquire("lab"):
        raise HTTPException(status_code=503, detail="busy")
    try:
        fields = await studio.draft(body.kind, body.notes, index.profile.get("name") or "the engineer", settings, http)
    except (httpx.HTTPError, json.JSONDecodeError, KeyError) as exc:
        log.error("draft failed: %s", exc)
        raise HTTPException(status_code=502, detail="draft_failed") from exc
    finally:
        gate.release()
    return {"fields": fields}


class PreviewRequest(BaseModel):
    kind: str = Field(pattern="^(project|experience)$")
    doc: dict
    question: str = Field(min_length=3, max_length=500)


@app.post("/v1/studio/preview", dependencies=[Depends(require_key)])
async def studio_preview(body: PreviewRequest) -> dict:
    if not body.doc.get("_id"):
        raise HTTPException(status_code=422, detail="doc needs an _id")
    if not await gate.acquire("lab"):
        raise HTTPException(status_code=503, detail="busy")
    try:
        return await studio.preview_answer(body.kind, body.doc, body.question, index.profile, settings, http)
    except (httpx.HTTPError, KeyError) as exc:
        log.error("preview failed: %s", exc)
        raise HTTPException(status_code=502, detail="preview_failed") from exc
    finally:
        gate.release()


# ---------- guided tour ----------
tours = tour.TourCache(settings.index_path.parent / "tour")


def _content_hash() -> str:
    return hashlib.sha256("|".join(sorted(c.hash for c in index.chunks)).encode()).hexdigest()[:16]


async def _tour(persona: str) -> dict:
    engines = voice["engines"]
    if engines is None:
        raise HTTPException(status_code=503, detail="voice_not_ready")
    return await tours.get_or_build(
        persona, chunks=index.chunks, content_hash=_content_hash(), owner=index.profile.get("name") or "the engineer",
        tts=engines.tts, settings=settings, client=http,
    )


@app.get("/v1/tour/{persona}", dependencies=[Depends(require_key)])
async def get_tour(persona: str) -> dict:
    if persona not in tour.PERSONAS:
        raise HTTPException(status_code=404, detail="unknown persona")
    try:
        return await _tour(persona)
    except (httpx.HTTPError, json.JSONDecodeError, KeyError, ValueError) as exc:
        log.error("tour failed: %s", exc)
        raise HTTPException(status_code=502, detail="tour_failed") from exc


@app.get("/v1/tour/{persona}/{i}.wav", dependencies=[Depends(require_key)])
async def get_tour_audio(persona: str, i: int) -> FileResponse:
    path = tours.audio_path(persona, i) if persona in tour.PERSONAS and 0 <= i < 20 else None
    if path is None or not path.exists():
        raise HTTPException(status_code=404, detail="not found")
    return FileResponse(path, media_type="audio/wav")


# ---------- ingestion ----------
@app.post("/v1/ingest", dependencies=[Depends(require_key)])
async def ingest() -> dict:
    try:
        result = await index.rebuild(http)
        if voice["engines"] is not None:
            voice["engines"].stt.hotwords = _hotwords()
        return result
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"ingest failed: {exc}") from exc


# ---------- voice (WebSocket) ----------
def _voice_turn(m: dict) -> None:
    scheduler.touch()
    if m.get("first_audio_ms"):
        metrics.observe_voice_reply(m["first_audio_ms"])



@app.websocket("/v1/voice")
async def voice_ws(ws: WebSocket, token: str = ""):
    """Live voice call. Auth: a short-lived single-use token signed by Next.js (see voice/token.py)."""
    from .voice.session import VoiceDeps, VoiceSession

    origin = ws.headers.get("origin", "")
    allowed = {*settings.voice_allowed_origins, settings.site_url.rstrip("/")}
    claims = voice_tokens.verify(token)
    if origin not in allowed or claims is None:
        await ws.close(code=4401, reason="unauthorized")
        return
    await ws.accept()
    engines = voice["engines"]
    if engines is None or voice["sessions"] >= settings.voice_max_sessions:
        code = "busy" if engines is not None else "unavailable"
        await ws.send_json({"type": "error", "code": code, "message": "Voice is not available right now."})
        await ws.close(code=1013)
        return
    voice["sessions"] += 1
    scheduler.touch()
    log.info("voice call started (%d active)", voice["sessions"])
    try:
        metrics.count("voice_calls")
        deps = VoiceDeps(
            settings, http, index, gate, limiter, engines,
            on_turn=_voice_turn,
        )
        await VoiceSession(ws, deps, claims.get("ip") or "unknown").run()
    finally:
        voice["sessions"] -= 1
        log.info("voice call ended (%d active)", voice["sessions"])
        try:
            await ws.close()
        except RuntimeError:
            pass  # already closed by the client
