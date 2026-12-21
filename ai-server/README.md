# Portfolio AI gateway

Local backend for the portfolio's AI twin. Every model runs on this machine's GPU through Ollama, with no third-party AI APIs.

```
browser -> Next.js /api/ai/chat -> gateway (this) -> Ollama
                                   ├─ /v1/context: Llama Guard check + hybrid search (in parallel)
                                   └─ /v1/chat/completions: OpenAI-compatible stream
```

| Role       | Model             | Context | VRAM    |
| ---------- | ----------------- | ------- | ------- |
| Chat       | `qwen3:14b` (Q4)  | 8k      | ~10.5 GB |
| Safety     | `llama-guard3:1b` | 4k      | ~1.5 GB |
| Embeddings | `bge-m3`          | 8k      | ~0.7 GB |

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
```

`GET /health` (no key) shows which models are loaded, VRAM use, index size and the queue. The chat panel's status pill reads it through `/api/ai/health`, which exposes only the status.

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
- Unsafe input (Llama Guard) gets a fixed reply, and the chat model is never called.
- The system prompt treats retrieved notes as data, keeps the twin to Nitish's work (no general coding help) and never names confidential clients.

## Tests and evals

```bash
uv run pytest -q                 # unit tests, no Ollama needed
uv run python evals/run.py -v    # 14 end-to-end cases against the running site + gateway
```

Run the evals after changing the prompt (`lib/ai/persona.ts`), the model or the retrieval code. Each run sends 14 requests, so it uses about half of one IP's 10-minute rate-limit budget.

## Tracing (optional)

```bash
uvx arize-phoenix serve                       # UI at http://localhost:6006
PHOENIX_COLLECTOR_ENDPOINT=http://localhost:6006/v1/traces   # in .env
```

Each request is traced: guard, retrieval (with the chosen chunks), and the LLM call with time to first token and token usage.
