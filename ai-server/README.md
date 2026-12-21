# Portfolio AI gateway

Local backend for the portfolio's AI twin, text and voice. Every model runs on this machine (LLMs on the GPU through Ollama), with no third-party AI APIs.

```
text:  browser -> Next.js /api/ai/chat -> gateway (this) -> Ollama
                                         ├─ /v1/context: Llama Guard + hybrid search + persona prompt
                                         └─ /v1/chat/completions: OpenAI-compatible stream
voice: browser --(one-time ticket from Next.js /api/ai/voice)--> gateway /v1/voice (WebSocket)
         mic 16 kHz -> Silero VAD -> Whisper -> search -> LLM stream (Llama Guard alongside)
         -> sentence splitter -> Kokoro -> 24 kHz audio back, sentence by sentence
```

| Role       | Model             | Context | VRAM    |
| ---------- | ----------------- | ------- | ------- |
| Chat       | `qwen3:14b` (Q4)  | 8k      | ~10.5 GB |
| Safety     | `llama-guard3:1b` | 4k      | ~1.5 GB |
| Embeddings | `bge-m3`          | 8k      | ~0.7 GB |
| Speech to text | `faster-whisper large-v3-turbo` (int8) | GPU | ~1.2 GB |
| Text to speech | Kokoro-82M (ONNX) | CPU | none |
| Voice activity | Silero VAD v5 (ONNX) | CPU | none |

Everything together uses about 15.3 of 16.3 GB on an RTX 5060 Ti, including the display. Set `WHISPER_DEVICE=cpu` and `WHISPER_COMPUTE_TYPE=int8` to free about 1.2 GB if the GPU runs short (STT is then slower).

At startup the gateway creates `portfolio-chat` and `portfolio-guard` from the base models with a fixed context. Ollama's `/v1` API can't set `num_ctx` per request, and its 32k default would push the stack past 16 GB. Thinking is turned off per request (`reasoning_effort: "none"`), and all three models are kept loaded (`keep_alive: -1`).

## Run

```bash
ollama pull qwen3:14b && ollama pull llama-guard3:1b && ollama pull bge-m3
cp .env.example .env      # set GATEWAY_KEY (and SANITY_READ_TOKEN once the dataset is private)
uv sync
uv run uvicorn gateway.main:app --host 127.0.0.1 --port 8787
```

The site's `.env.local` needs the same key:

```
AI_GATEWAY_URL=http://localhost:8787
AI_GATEWAY_KEY=<same as GATEWAY_KEY>
SANITY_WEBHOOK_SECRET=<optional, for /api/sanity/webhook>
AI_GATEWAY_PUBLIC_URL=<optional: where browsers reach the gateway for voice; defaults to AI_GATEWAY_URL>
```

`GET /health` (no key) shows which models are loaded, VRAM use, index size and the queue. The chat panel's status pill reads it through `/api/ai/health`, which exposes only the status.

## Voice

```bash
uv sync --extra voice                        # faster-whisper, kokoro-onnx, onnxruntime, CUDA libs
uv run python -m gateway.voice.download      # Kokoro (~330 MB) + Silero VAD into models/ (gitignored)
```

Whisper downloads itself on first start (~1.6 GB, cached by Hugging Face). Without the `voice` extra, the gateway runs text only and reports voice as `unavailable` in `/health`.

- **Latency** (end of speech → first audio, measured on this machine): about 0.8–1.1 s on the server for English, plus the 0.45 s of silence the VAD waits for to know you've finished. That's 1.2–1.7 s in total; Hindi is about 0.5 s slower. It breaks down as Whisper ~0.3 s (0.13 s of that is language detection), search ~30 ms, first LLM token ~0.25 s, and the first phrase through Kokoro ~0.3 s.
- **Speculative guard:** the LLM starts right after retrieval while Llama Guard checks the question. No audio or captions are released until the guard says the question is safe.
- **Barge-in:** speaking over the twin stops it within about 0.3 s. While it talks, the speech threshold is raised, so its own voice leaking into the mic doesn't count as an interruption; headphones still work best.
- **Hindi:** Whisper detects the language each turn; the twin answers in Hindi with a Kokoro Hindi voice.
- **Hotwords:** names, companies and technologies from the Sanity content bias Whisper, so it writes "NstarX", not "NSTAR X". They update on every re-index.
- **Auth:** the browser can't hold the gateway key, so Next.js signs a single-use ticket valid for 2 minutes (`lib/ai/voice-token.ts`, verified in `gateway/voice/token.py`). The WebSocket also checks the page's `Origin`.
- **Limits:** 2 calls at once, 5 minutes per call, hang-up after 60 s of silence, and each turn counts against the per-IP rate limit.
- **Privacy:** audio is processed in memory and never written to disk or logs.
- Voices: `TTS_VOICE_EN` and `TTS_VOICE_HI` (any Kokoro voice name, e.g. `af_heart`, `am_michael`, `bm_george`, `hf_alpha`, `hm_omega`).
- Benchmark: `PYTHONPATH=. uv run python evals/voice_call.py` places headless calls (English, a follow-up, Hindi, barge-in, unsafe input) and prints what was heard, the replies and the latency.

In production the browser must reach the gateway's WebSocket, so set `AI_GATEWAY_PUBLIC_URL` on the site (for example the Cloudflare Tunnel hostname, P4) and add the site's origin to `VOICE_ALLOWED_ORIGINS`.

## Content and the search index

On every start the gateway pulls published content from Sanity and splits it into chunks: profile, jobs, a career timeline, projects, skills, services, education and blog posts. It writes them to `data/index.json`, which is gitignored. Only chunks whose text changed are embedded again, so a restart takes about a second.

- **New project or job:** publish it in Sanity. A Sanity webhook to `/api/sanity/webhook` re-indexes right away; otherwise it is picked up on the next start (or `POST /v1/ingest`).
- `visibility: hidden` projects are skipped. `twin-only` projects are indexed with no public link.
- `confidential` projects never index the client name.
- `aiNotes` are indexed as private background notes, which the twin uses but doesn't quote. Make the Sanity dataset private before relying on that: in a public dataset anyone can read them through the API.

## Protection

- Every endpoint except `/health` needs `Authorization: Bearer <GATEWAY_KEY>`. Without a configured key, it refuses all requests.
- Rate limit: 30 requests per 10 minutes per visitor IP, forwarded by Next.js as `X-Client-IP`.
- GPU gate: at most 4 answers are generated at once; others wait up to 20 s, then get a 503 ("busy").
- Unsafe input (Llama Guard) gets a fixed reply. In text chat the model is never called; in voice its speculative draft is thrown away before anything is spoken or shown.
- The system prompt treats retrieved notes as data, keeps the twin to Nitish's work (no general coding help) and never names confidential clients.

## Tests and evals

```bash
uv run pytest -q                 # unit tests, no Ollama or GPU needed
uv run python evals/run.py -v    # 14 end-to-end cases against the running site + gateway
```

Run the evals after changing the prompt (`gateway/persona.py`, shared by text and voice), the model or the retrieval code. Each run sends 14 requests, so it uses about half of one IP's 10-minute rate-limit budget.

## Tracing (optional)

```bash
uvx arize-phoenix serve                       # UI at http://localhost:6006
PHOENIX_COLLECTOR_ENDPOINT=http://localhost:6006/v1/traces   # in .env
```

Each request is traced: guard, retrieval (with the chosen chunks), and the LLM call with time to first token and token usage.
