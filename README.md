This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Sales engine: AI architect, leads and bookings

`/architect` turns a visitor's description into a solution brief (local LLM, via `POST /v1/scope` on the
AI gateway), then adds a deterministic price from the Sanity service prices (`lib/pricing.ts`), an
own-GPU vs cloud running-cost comparison and an architecture diagram built from a fixed catalogue
(`lib/architecture.ts`). Proposals are HMAC-signed, so the PDF (`POST /api/proposal`) and lead capture
only accept what the server produced.

Leads from the architect and the contact form go to a **private** Sanity dataset, you get an email,
and Cal.com bookings are attached to the lead with a pre-call brief. `/dashboard` lists leads for the
owner only (everyone else gets a 404).

| Variable | Purpose |
| --- | --- |
| `LEADS_DATASET` | Private Sanity dataset for leads (default `leads`). Create it in sanity.io/manage with visibility **private**. |
| `SANITY_API_TOKEN` | Editor token; already used for content scripts. Writes leads. |
| `LEADS_SIGNING_SECRET` | Signs proposals (falls back to `AI_GATEWAY_KEY`). |
| `RESEND_API_KEY`, `LEAD_ALERT_EMAIL` | Email alerts via Resend. Without a verified domain, Resend only delivers to your account email, which is fine for alerts. |
| `RESEND_FROM` | Optional sender, e.g. `Leads <leads@yourdomain.com>` once the domain is verified. |
| `NEXT_PUBLIC_CALCOM_LINK` | Your Cal.com event, e.g. `yourname/30min`. |
| `CALCOM_WEBHOOK_SECRET` | Cal.com → Settings → Developer → Webhooks: URL `https://<site>/api/cal/webhook`, trigger *Booking created*, same secret. |
| `OWNER_EMAILS` | Comma-separated verified Clerk emails allowed into `/dashboard`. |

## Recruiter tools, pitch links and the public MCP server

- `/match`: paste a job description and get a requirement-by-requirement fit report (strong, partial or
  gap) with links to the evidence, plus a signed PDF. The gateway's `/v1/match` lets the model cite only
  retrieved notes, then checks every named tool or domain against the cited text and downgrades claims
  it can't find.
- `/for/<slug>`: personalised pitch pages. Create a **Pitch** in the Studio's *Pitches and leads*
  workspace (`/studio/private`, stored in the private `LEADS_DATASET`). The page content is generated
  once by the local LLM and cached on the document; opens are recorded and emailed to you (at most one
  alert per 30 minutes), and questions visitors ask the twin on that page show up on `/dashboard`.
  `/for/<slug>/resume.pdf` is the normal resume with the most relevant projects first.
- `/mcp`: a public, stateless MCP server (Streamable HTTP). Tools: `get_profile`, `get_experience`,
  `list_projects`, `get_project`, `search_portfolio`, `check_job_fit`, `request_intro` (rate-limited,
  creates a lead). Connect it with `claude mcp add --transport http ask-nitish https://<site>/mcp`,
  or in Claude via Settings → Connectors → Add custom connector (needs the deployed HTTPS URL).

`NEXT_PUBLIC_LEADS_DATASET` sets the dataset of the Studio's private workspace (default `leads`).

### Guided tour, avatar and Studio AI actions

- **60-second tour** (hero button, shown when the voice engine is up): two scripts, "I'm hiring" and
  "I need an AI solution", written by the local LLM from the indexed content and pre-rendered with
  Kokoro (`ai-server/data/tour/`). The cache key includes the content hash, so publishing in Sanity
  produces a fresh tour. Sentences with numbers that aren't in the content, or with gendered pronouns,
  are dropped. The player scrolls to and highlights each homepage section, skips sections that are
  switched off, and pauses when the visitor asks a question.
- **Talking avatar** in the voice call: an SVG face whose mouth follows the twin's audio level, with
  blinking and listening/thinking poses. No GPU use.
- **Studio actions** on projects and experience (owner only: sign in on the site with an
  `OWNER_EMAILS` account first):
  - *Draft with AI*: paste rough notes and the fields are filled in. Any sentence or result with a
    number that isn't in the notes is dropped; empty results never overwrite existing fields.
  - *Ask the twin*: answers a question using only the open draft, formatted exactly as the index will
    see it, so you can check the twin before publishing.

## Lab, live stats and GPU scheduling

- **`/lab`** lists the live demos. **`/lab/sql` (Ask your database)**: a visitor's question becomes one
  SQLite query on a seeded sample sales database (`ai-server/data/lab/sales.db`, regenerated
  automatically, never committed). Before it runs, sqlglot checks it is a single read-only SELECT on
  the four demo tables and adds a LIMIT. It then runs on a read-only connection with a SQLite
  authorizer, a 2 s budget and a 200-row cap. A rejected or failing query is fed back to the model once
  to fix itself. The chart type is the model's suggestion checked against the real columns. The summary
  sentence only rephrases facts that code computed (top, total, share, change, in lakh/crore); any
  number it quotes that isn't in those facts drops the sentence. The same query is shown translated to
  PostgreSQL, Snowflake, BigQuery, SQL Server and MySQL.
- **`/lab/agent` (Governed agent)**: a support agent with seven tools (tickets, orders, refunds, order
  status, email, delete customer) over a per-visitor sandbox copy of the sample store (30-minute
  sessions, nothing real happens). `ai-server/policies/support_agent.yaml` decides every call: allow,
  approve (the visitor clicks Approve or Reject) or deny, first matching rule wins, unlisted tools are
  denied. Conditions are parsed rather than eval'd, and the facts they read (amount paid, status, refunds
  so far) come from the database, not from the model. Every proposal, decision, approval and result goes
  into a hash-chained audit log; the page's "Try tampering" button edits one entry and re-verifies it on
  the gateway. Answer sentences that claim an action no tool performed are dropped. Ticket T-1003 hides
  a prompt injection: in testing the model tried `delete_customer` and the policy blocked it.
  The six sample prompts skip Llama Guard (the 1B guard flagged "Handle ticket T-1003" as violent);
  typed messages are guarded with a support-desk context turn, which removes most of those false
  positives while still catching harmful requests.
- **`/lab/test` (Self-healing tests)**: `ai-server/lab_testagent/checkout.test.yaml` was written for
  Release 1.0 of a sample shop (`app_v1.html`). Release 2.0 (`app_v2.html`) renames every id, label and
  button; Release 2.1 is 2.0 with a real pricing bug. The test runs in headless Chrome through
  Playwright (`LAB_BROWSER_CHANNEL`, default the installed Chrome); every request is answered from
  memory and anything else is aborted. When a selector stops matching exactly one visible element,
  the model picks the intended element from a snapshot of the page, and code builds a stable selector
  for it and checks it (unique, visible, right kind) before retrying. Exact-value checks narrow a
  labelled wrapper to the element that holds the value. Failed assertions are reported as likely
  bugs and never healed; no confident match means the step fails. Heals are remembered for 24 h when
  the page and step are identical, so repeat runs need no model calls. Steps stream to the page as
  NDJSON, and the run ends with a YAML patch for review.
- **`/lab/vision` (Invoice reader) and on-demand model swap**: the 14B chat model and a vision model
  don't both fit in 16 GB, so `gateway/models.py` swaps them. Reading an image takes every GPU slot
  (waiting for any running answer), unloads `portfolio-chat`, loads `portfolio-vision`
  (`VISION_MODEL`, default `qwen3-vl:8b-instruct`, `ollama pull qwen3-vl:8b-instruct` first) and points chat at it, so
  the site keeps answering on the 8B. After `VISION_HOLD_S` (default 300 s) without vision use and with
  the GPU idle, it swaps back. The model only transcribes the invoice into a JSON schema;
  `gateway/lab_vision.py` checks every line, the subtotal, the tax at the printed rate, the total and
  the date, and marks unreadable values as unchecked rather than wrong. The three sample invoices
  (fictional vendors, `ai-server/lab_vision/make_samples.py`) include one with the vendor's own
  arithmetic slip. Uploads are shrunk in the browser and read in memory, never stored. The same
  manager re-pins the current chat model every minute, because Ollama's `/v1` endpoint resets
  keep-alive to 5 minutes on each call. `MODEL_SWAP_ENABLED=false` turns the demo off.
- **Browser fallback** (`lib/ai/browserTwin.ts`): when `/api/ai/health` says the gateway is offline,
  the chat offers to run Qwen2.5 1.5B in the visitor's browser with WebLLM (WebGPU, in a Web Worker;
  about 900 MB the first time, then cached by the browser). It is grounded on `/api/ai/knowledge`, a
  pack built from Sanity with only public content (no `aiNotes`, no twin-only or hidden projects, no
  confidential client names), searched with BM25 in the browser. Harmful requests get the fixed
  refusal from a keyword check before the model, as there is no Llama Guard in the browser. The chat
  switches back to the GPU twin as soon as the gateway is reachable. `?ai=browser` tries it while the
  gateway is up (`&model=<id>` compares other small models).
- **Idle-time jobs** (`gateway/jobs.py`): run only after `IDLE_AFTER_S` (default 600 s) with no visitor
  requests and no voice call, use the GPU at the lowest priority, and stop at their next checkpoint
  when a visitor arrives (retried in the next quiet window). *Content re-index* (6 h) catches Sanity
  edits whose webhook was missed and refreshes the tour; *Twin evals* (24 h) run `evals/cases.yaml`
  through the chat pipeline inside the gateway; *Lab warm-up* (12 h) precomputes the NL2SQL sample
  answers (shown as precomputed) and the test agent's heals. Results are in `data/jobs.json`, on
  `/how-it-works` and at `GET /v1/jobs`; `POST /v1/jobs/{name}/run` runs one now. `IDLE_JOBS_ENABLED=false`
  turns them off.
- **`/how-it-works`**: architecture, the enterprise mapping table and live gateway numbers
  (`GET /v1/stats` through `/api/ai/stats`): first-token time once a chat reaches the GPU, queue wait,
  tokens/s, voice reply time, today's counts, VRAM and loaded models.
- **Grafana** (`ai-server/observability/`): the gateway serves Prometheus metrics at `GET /metrics`
  (gateway key required; counts and timings only, no visitor data): first-token, queue-wait, tokens/s
  and voice-reply histograms, events by kind, GPU VRAM/utilisation/temperature from `nvidia-smi`,
  queue depth, which model set is in VRAM, swaps, and each idle job's last status, duration and eval
  pass rate. To run Prometheus and Grafana (Docker, bound to localhost):
  `cd ai-server && uv run python observability/write_key.py` once (copies `GATEWAY_KEY` into the
  gitignored `observability/secrets/`), then `docker compose -f observability/docker-compose.yml up -d`
  and open http://localhost:3001 (read-only without signing in; set `GRAFANA_ADMIN_PASSWORD` to edit).
  The dashboard is generated by `observability/make_dashboard.py`. GPU numbers come from `nvidia-smi`
  rather than NVIDIA's DCGM exporter, which only runs on Linux.
- **Priority queue**: voice > chat > Lab and visitor tools > background jobs. Keep
  `MAX_CONCURRENT_CHATS` equal to Ollama's `OLLAMA_NUM_PARALLEL`, otherwise Ollama queues on its own
  and the priorities stop working. Recommended on a 16 GB card: two slots. Set these Windows user
  environment variables and restart the Ollama app: `OLLAMA_NUM_PARALLEL=2`,
  `OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q8_0`; then put `MAX_CONCURRENT_CHATS=2` in
  `ai-server/.env`. Flash attention and the 8-bit KV cache shrink each slot's memory, so two slots fit
  in the same VRAM one used without them (about 14.4 GB with chat, guard and embeddings loaded), and
  the vision swap still fits.
- **Load test**: `cd ai-server && uv run python evals/load.py` (5 visitors × 3 chat turns plus an
  architect brief through the real site). On the RTX 5060 Ti, all 15 turns succeed either way:

  | | 1 slot | 2 slots |
  |---|---|---|
  | First word, p50 / max | 10.8 s / 13.8 s | 5.5 s / 12.2 s |
  | Full answer, p50 / max | 13.0 s / 16.5 s | 9.0 s / 14.9 s |
  | Queue wait, p50 | 10.0 s | 5.1 s |
  | Tokens/s per answer | 43.5 | 31.2 |
  | Whole test | 57.8 s | 43.2 s |

  Each answer streams a little slower with two running, but visitors wait half as long to start.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
