# Portfolio v2: Enhancement Plan

**Goal:** turn the portfolio into a **working sales tool** that (1) impresses recruiters and (2) turns visitors into paying clients for AI services. **Every AI component runs locally** on your own **16 GB VRAM GPU** (no OpenAI, no ElevenLabs), and **adding new projects or experience takes zero code changes**.

**The positioning that makes this work:**
> *"I'm a Forward Deployed AI Engineer. I build private AI that runs on your own hardware, so your data never leaves your network. I did it for an enterprise on NVIDIA DGX H200 clusters. This site is the small-scale proof: the AI you're talking to right now runs on my own GPU, with the same architecture."*

Making everything local is the **sales pitch**. Banks, hospitals, law firms, government bodies and Indian companies under the DPDP Act pay a premium for on-prem AI. Your record (GenAI Lab at NstarX, the HPE government chatbot on 140 Cr records, the Intel RAG system) already proves you can deliver it. **The site is a miniature GenAI Lab**: same gateway pattern, same guardrails, same governance, same tracing, just on one GPU instead of a DGX cluster.

| GenAI Lab (NstarX, DGX H200) | Portfolio v2 (your 16 GB GPU) |
|---|---|
| NVIDIA NIM / vLLM serving | Ollama → llama.cpp `llama-server` |
| OpenAI-compatible LLM gateway | FastAPI OpenAI-compatible gateway |
| Llama Guard + NeMo Guardrails | Llama Guard 3 1B + topic rails |
| Policy-as-code per agent, approvals, audit trail | `policies/*.yaml` per tool, owner approval, hash-chained audit log |
| MCP tools layer | MCP servers for content, leads, calendar, GitHub |
| Arize Phoenix tracing + eval harness | Arize Phoenix (self-hosted) + eval set in CI |
| Milvus + hybrid / tree-index RAG | pgvector + hybrid RAG |
| Helm / ArgoCD / Kubernetes | Docker Compose (Helm chart optional) |

### Design principles
1. **Sanity is the single source of truth.** You publish a document and everything else (page, AI knowledge, resume PDF, SEO, translations) updates itself.
2. **Every GB of VRAM has a job.** There is a fixed always-loaded set of models, on-demand models, and idle-time jobs.
3. **The AI acts, not only chats.** It shows projects, draws architectures, estimates, books calls and captures leads, all through **MCP tools under policy**.
4. **No friction for visitors.** No sign-in, the full site is visible, and the AI is one click away.
5. **Measured, not guessed.** Every answer is traced in Phoenix, evaluated in CI, and tied to a funnel metric.
6. **Onboard with a policy file, not code.** New tools, connectors and agents are added by config (the same principle as GenAI Lab).

---

## 0. Audit and content status

### 0.1 Site bugs (fix first)

| # | Issue | Where | Why it hurts |
|---|-------|-------|--------------|
| 1 | **Signed-out visitors see only the hero.** All other sections render only after Clerk login | [PortfolioContent.tsx](components/PortfolioContent.tsx) (`if (!user) return <HeroSection />`) | Recruiters and clients see almost nothing. This is the most damaging bug. |
| 2 | Talking to the AI also requires sign-in | [HeroSection.tsx](components/sections/HeroSection.tsx) | Most visitors won't sign up on a stranger's site. |
| 3 | Internal content types are rendered as public sections (SiteSettings, Navigation, Author, Category, Page, Article, SocialMedia) | [PortfolioContent.tsx](components/PortfolioContent.tsx) | CMS internals leak onto the page; section order is hard-coded. |
| 4 | Stray `<p>Hello</p>` in hero | [HeroSection.tsx](components/sections/HeroSection.tsx) | Looks unfinished on the first screen. |
| 5 | Generic `title: "GenAI portfolio"`, no OG image or SEO metadata | [app/(portfolio)/layout.tsx](app/(portfolio)/layout.tsx) | Weak Google/LinkedIn previews. |
| 6 | Chat = OpenAI ChatKit, Voice = ElevenLabs | [actions/create-session.ts](actions/create-session.ts), [actions/get-signed-url.ts](actions/get-signed-url.ts), [Chat.tsx](components/chat/Chat.tsx), [CallAgent.tsx](components/CallAgent.tsx) | Paid per use, cloud, and contradicts the pitch. |
| 7 | Logs the ChatKit payload (user info) and API key presence | `create-session.ts`, `layout.tsx` | Leaks data into logs. |
| 8 | ChatKit script loaded globally on every page | `layout.tsx` | Slower first load. |
| 9 | Inconsistent query field names (`headLine`/`headline`, `Location`, `yearOfExperience`/`yearsOfExperience`) | Hero vs ChatWrapper | Fields silently render empty. |
| 10 | Manual fields that go stale: `yearOfExperience`, skill `percentage` | `profile`, `skill` schemas | Every new job needs manual edits. Compute them instead (§2.3). |
| 11 | The `skill.yearOfExperience` description says "Hex color code…" | [skill.ts](sanity/schemaTypes/skill.ts) | Copy-paste bug that confuses editors. |
| 12 | Skill categories are wrong (Kubernetes → frontend, Next.js → devops, Airflow → desktop, PostgreSQL/MongoDB → frontend) | Sanity data | The skills chart groups things nonsensically. |

### 0.2 Content status (Sanity, as of 2026-12-21)

| Item | Status | Action |
|---|---|---|
| NstarX: Sr. FDE & AI Architect (Apr 2026 →) | ✅ Imported with 3 case studies | Upload cover images; confirm the ⚠️ items in [content/nstarx-products.md](content/nstarx-products.md) |
| Ganraj Group: Co-Founder & AI Product Lead (Jan 2025 – Mar 2026) | ✅ Imported (description + responsibilities) | **Add achievements with numbers** and the skills used. It is empty now |
| HCL (Sept – Dec 2024) | ✅ End date fixed | — |
| HPE title is just "lead" | ⚠️ | Use a precise title (e.g. "Lead AI Engineer" / "Technical Lead, Conversational AI") |
| 7 old projects have no description | ❌ | Write them up as case studies or unpublish them. Empty cards hurt |
| ~60 skills, duplicated (FastAPI ×2, PostgreSQL ×3, TailwindCSS ×2, LangChain ×2) | ❌ | Merge to about 25 skills, fix categories, drop % bars |
| Bio is buzzwords | ❌ | *"Forward Deployed AI Engineer. I ship private, on-prem GenAI (agents, RAG, NL2SQL, voice) from idea to production."* |
| Hedged resume text ("e.g., Pinecone or Faiss") | ❌ | State what you actually used |
| Import tooling | ✅ [scripts/import-nstarx.mjs](scripts/import-nstarx.mjs) | Safe to re-run: keeps cover images, stops if drafts exist |

---

## 1. Local AI architecture, tuned for a 16 GB GPU

### 1.1 Hosting reality
Vercel cannot run models. The site stays on Vercel. The **AI server runs on your PC** (Docker Desktop + WSL2 + NVIDIA Container Toolkit), exposed through **Cloudflare Tunnel** (free, no open ports). When your PC is off, the site falls back to **in-browser WebGPU models**, then to "leave a message".

```mermaid
graph TD
    V[Visitor browser] -->|HTTPS| N[Next.js on Vercel<br/>UI · Sanity · API routes · AI SDK]
    V -->|WebSocket audio + events| T[Cloudflare Tunnel]
    N -->|OpenAI-compatible HTTP + JWT| T
    EXT[External AI clients<br/>Claude Desktop · IDEs] -->|Streamable HTTP| T
    T --> G[AI Gateway · FastAPI<br/>auth · rate limit · guard · GPU scheduler]
    subgraph PC[Your PC · 16 GB GPU · docker compose]
      G --> GR[Llama Guard 3 1B<br/>input/output safety]
      G --> AG[Agent runtime<br/>policy engine · tool router]
      AG --> MCP[MCP servers<br/>portfolio · leads · calendar · github · pricing]
      G --> L[LLM · Ollama / llama-server]
      G --> S[STT · faster-whisper + Silero VAD]
      G --> K[TTS · Kokoro]
      AG --> RAG[Hybrid RAG<br/>bge-m3 CPU · rerank CPU]
      RAG --> D[(Postgres + pgvector<br/>knowledge · leads · chats · cache · audit)]
      G --> J[Idle-time job worker]
      G --> O[Arize Phoenix · Grafana · Umami · Uptime Kuma]
      G --> PUB[Public MCP server<br/>read-only 'Ask Nitish']
    end
    SAN[Sanity CMS] -->|webhook on publish/unpublish| G
    V -.->|server offline| W[WebGPU fallback<br/>WebLLM · transformers.js · kokoro-js]
```

### 1.2 VRAM budget (16 GB)

> Model names are current families as of late 2026. Check the latest versions before installing, and pick the final LLM with the eval set (§3.10), not by gut feel.

**Hot set** (always loaded, no cold start):

| Component | Model | Precision | VRAM |
|---|---|---|---|
| Chat / agent LLM | **Qwen3-14B-Instruct** class (strong tool calling, Hindi OK) | Q4_K_M | ~9.0 GB |
| KV cache | 2 parallel slots × 8k ctx, `q8_0` KV, flash-attention | q8 | ~1.3 GB |
| STT | **faster-whisper large-v3-turbo** | int8_float16 | ~1.2 GB |
| TTS | **Kokoro-82M** (English + Hindi voices, Apache 2.0) | fp16 | ~0.4 GB |
| Safety | **Llama Guard 3 1B** (same idea as GenAI Lab, smaller) | Q4 | ~0.9 GB |
| CUDA contexts / overhead | 3–4 processes | — | ~1.0 GB |
| **Total** | | | **~13.8 GB** (about 2 GB headroom) |

**On CPU:** `bge-m3` query embeddings (ONNX int8, ~60–100 ms), `bge-reranker-v2-m3` (~80 ms for 20 candidates) and Silero VAD. Bulk re-embedding uses the GPU only in the idle queue.

> ⚠️ **If this GPU also drives your monitor,** Windows takes 0.5–1.5 GB. Plug the monitor into the motherboard's iGPU if possible. Otherwise drop to 1 KV slot or a 12B model.

**On-demand set** (the scheduler swaps these in):

| Use | Model | VRAM | When |
|---|---|---|---|
| Vision (Lab: invoice/screenshot/diagram) | Qwen3-VL-8B / Gemma 3 12B class | ~6–8 GB | A Lab vision demo opens; chat temporarily uses an 8B fallback |
| Image generation (covers, OG images) | SDXL-Turbo / SD 3.5 Medium via ComfyUI | ~6–8 GB | **Idle-time only** |
| Fine-tuning (optional style LoRA) | Unsloth QLoRA on an 8B base | ~12 GB | Manual run; site switches to browser fallback |

### 1.3 Speed tricks for 16 GB

| Technique | Gain | How |
|---|---|---|
| **Speculative decoding** | 1.5–2× tokens/s | `llama-server` with a 0.6B draft model from the same family (+0.6 GB). Start on Ollama, switch in P6 |
| **KV quantisation + flash-attention** | 2× context per GB | `OLLAMA_FLASH_ATTENTION=1`, `OLLAMA_KV_CACHE_TYPE=q8_0` |
| **Prompt-prefix caching** | First token ~3× faster | Static system prompt + persona first, dynamic context last |
| **Semantic answer cache** | Common questions in < 200 ms, voice included | pgvector lookup (cosine > 0.93) → cached answer + **pre-rendered Kokoro audio** |
| **Parallel guard** | Safety without added latency | Llama Guard checks input *while* retrieval runs; output checked per sentence before TTS |
| **Sentence-level TTS streaming** | First audio while the LLM is still writing | Split on sentence boundaries, synthesise in parallel |
| **Keep-alive + warm-up** | No cold starts | `keep_alive: -1` for the hot set; warm-up request at boot |

**Expected (16 GB RTX-class, 14B Q4):** 35–55 tokens/s (60–90 with speculative decoding), text time-to-first-token < 400 ms, voice reply < 1 s.

### 1.4 GPU scheduler (gateway)
- **P1 live voice** (max 2) → **P2 text chat** (max 4, the rest queued: "You're #2 in line") → **P3 Lab demos** (may swap models) → **P4 idle jobs** (only after 10 minutes with no traffic; paused instantly when someone arrives).
- Reads free VRAM through NVML before any load. `/health` exposes models loaded, VRAM, queue depth and tokens/s for the status pill and the public stats page.

### 1.5 Real-time voice pipeline (replaces ElevenLabs)
```
Mic (AudioWorklet, 16 kHz PCM, echo cancellation)
  → WebSocket → Silero VAD (endpoint ~300 ms silence)
  → faster-whisper streaming (live captions)
  → Llama Guard (parallel) + LLM streaming with MCP tool calls
  → sentence splitter → output guard → Kokoro TTS → audio chunks back
  → browser plays audio + drives avatar visemes (§3.6)
```
- **Barge-in:** speech during playback stops audio and cancels generation.
- **Language auto-detect:** Hindi in, Hindi out.
- **Latency budget:** VAD 300 + STT 150 + first sentence 300 + TTS 100 ≈ **850 ms**.
- Push-to-talk on mobile. *"Audio is processed on my server and never stored"*, with an opt-in to save the transcript.

**WebSocket protocol** (`wss://ai.<domain>/v1/voice?token=…`):

| Direction | Message | Payload |
|---|---|---|
| client → server | `audio` | binary PCM16 frames (20 ms) |
| client → server | `control` | `{type:"start"|"stop"|"interrupt", persona, lang?, section_in_view}` |
| server → client | `transcript` | `{role:"user"|"assistant", text, final:boolean}` |
| server → client | `tool` | `{name, args, result}` → rendered as UI cards |
| server → client | `audio` | binary chunk + `{visemes:[{t,v}]}` sidecar |
| server → client | `state` | `listening | thinking | speaking | queued(n)` |

### 1.6 Reliability & safety
- **Status pill:** 🟢 *Private AI online* · 🟡 *Running in your browser* · ⚪ *Offline: leave a message*.
- **Auth:** Cloudflare Turnstile → Next.js `/api/ai/token` → 5-minute JWT (`sub`=anon session, `persona`, `scope`) → the gateway verifies it.
- **Rate limits:** per IP 30 messages/10 min, per session token budget, global daily budget. All of these live in `policies/limits.yaml`.
- **Guardrails:** Llama Guard on input and output; topic rails (you, your services, AI in general); prices only from `pricingRule`; tool-output sanitising against prompt injection (retrieved text is wrapped as data and never treated as instructions).
- **Auto-recovery:** `restart: unless-stopped`, `cloudflared` as a Windows service, Uptime Kuma → Telegram alert.

---

## 2. Zero-code content system ("add a project, change nothing")

**Target workflow:** open Studio → paste notes or a GitHub URL → **✨ Draft with AI** → review → **Publish**. You don't touch any code. (The NstarX import used the same fields; [scripts/import-nstarx.mjs](scripts/import-nstarx.mjs) is the template for bulk imports.)

### 2.1 What happens automatically on publish

```mermaid
graph LR
    P[Publish in Sanity] --> W[Webhook · signed]
    W --> A[Next.js revalidateTag<br/>page · /projects/slug · sitemap · OG]
    W --> B[Gateway: re-chunk + embed<br/>this document only, hash-checked]
    B --> C[Invalidate semantic cache<br/>entries citing this doc]
    B --> Q[Idle queue]
    Q --> Q1[Hindi translation]
    Q --> Q2[Cover / OG image if missing]
    Q --> Q3[Generate 3 eval Q&As<br/>run regression]
    Q --> Q4[Index linked GitHub repo]
    Q --> Q5[Re-render tour script + cached audio]
    A --> R[Resume PDF regenerated on next request]
```

Unpublishing or deleting removes vectors, cache entries and eval cases the same way.

### 2.2 Data-driven homepage
- New singleton **`homePage`**: an ordered array of `{ type, enabled, title, variant }`.
- `PortfolioContent.tsx` becomes a **section registry** (`type → component`) rendered in CMS order.
- Internal types (siteSettings, navigation, author, category) are never rendered as sections.

### 2.3 Computed, never typed by hand
| Value | Computed from |
|---|---|
| Years of experience | Merged date ranges of all `experience` entries (overlaps counted once) |
| Skill depth | Years used across experience + number of projects that reference the skill (replaces `percentage`) |
| Skill → evidence | Reverse references: projects and jobs that use the skill |
| Current role badge | `experience.current == true` |
| "Founder experience" badge | Any `position` containing Founder / Co-Founder (Ganraj Group) |
| Featured projects | `featured` + `order`, falling back to most recent |
| Resume PDF, sitemap, JSON-LD, OG images | Generated from content |

### 2.4 Schema upgrades (one-time)
- **`project`** adds: `role`, `client` + `confidential`, `company` (ref → experience, so NstarX products group under NstarX), `duration`, `problem`, `solution` (blocks), `results[] {metric, value, context}`, `architecture` (Mermaid), `stackGroups[] {label, items[]}` (the full stack beyond the 8 linked skills), `gallery`, `videoUrl`, `demoUrl`, `relatedServices[]`, `githubRepo`, **`aiNotes`** (private context only the twin sees), `visibility` (`public` | `twin-only`).
- **`experience`** adds `aiNotes`, `results[]`, `projects[]` (reverse of `project.company`), and `roleType` (`employee` | `founder` | `consultant`).
- New types: `faq`, `pricingRule`, `pitch` (§3.1), `homePage`, `caseStudyRequest` (a lead's scoper brief, stored for the dashboard).
- Fix `skill.yearOfExperience` description; restrict skill categories with clear definitions.
- **Typed GROQ** via `npm run typegen`, so a field rename becomes a build error.

### 2.5 AI-assisted authoring inside Sanity Studio
Custom document actions call the local gateway:
- **✨ Draft with AI:** notes / JD / GitHub URL → structured fields.
- **🔍 Quality check:** flags missing metrics, hedged text ("e.g.", "or"), clichés, overly long bullets, date overlaps, confidential names when `confidential = true`, and empty achievements (this would have caught the empty Ganraj achievements).
- **🧪 Ask the twin:** previews how the twin answers about this document before you publish.

---

## 3. Features

Tags: **[Core]** must-have · **[Sales]** brings clients · **[Hire]** impresses recruiters · **[Wow]** memorable differentiator

### 3.1 [Sales][Hire] Personalised pitch links: `/for/<company>`
A `pitch` document (company, contact, need or job description, notes) generates a tailored page: a hero written for them, the most relevant case studies first (embedding similarity), a twin primed with their context, a tailored resume or proposal PDF, and a **Telegram alert when the link is opened** (what they viewed and what they asked). Use one per job application and one per outreach. **This has the biggest impact of any feature.**

### 3.2 [Core] AI Twin: agentic chat and voice
- **Hybrid RAG** (bge-m3 dense + sparse → CPU rerank → top 6) with **citations** that scroll to and highlight the source section.
- **Screen-aware** ("tell me more about *this*").
- **Personas:** 👔 *I'm hiring* · 💼 *I need AI built* · 🧑‍💻 *I'm a developer*. Auto-suggested from referrer or UTM.
- **Tools via MCP** (§3.13), each one rendered as UI.
- **Hindi, English and Hinglish**, text or voice.
- **Honest about gaps:** offers to pass unknown questions to you, which creates a lead.

**System prompt outline** (prefix-cacheable, static parts first):
1. Identity: *"You are Nitish's AI twin: a Forward Deployed AI Engineer…"*; first person, concise, no invented facts.
2. Rules: answer only from retrieved context and tool results; cite `[n]`; say "I don't know, want me to ask Nitish?"; never quote prices outside `estimate_project`; never name confidential clients.
3. Persona block (hiring / client / developer).
4. Tool usage guidance (when to show, estimate or book).
5. *(dynamic)* section in view, pitch context, retrieved chunks.

### 3.3 [Sales][Wow] Live Solution Architect (Project Scoper)
The visitor describes a problem by text or voice. The agent asks 3–5 qualifying questions (data, users, on-prem vs cloud, integrations, timeline, budget band), then **builds the answer live**:
1. an **architecture diagram** (Mermaid, streamed),
2. the recommended stack and package,
3. a **price range** from `pricingRule` (the LLM picks inputs; a deterministic formula sets the price),
4. an **on-prem vs cloud-API ROI** (*"At 50k queries/month you'd pay about ₹X to a cloud API; a ₹Y GPU server pays back in Z months"*),
5. a branded **PDF proposal** + **"Book a call about this"**, with the brief attached to the lead.

**Pricing formula (example `pricingRule`):** `price = base[service] × complexity(1.0–2.5) × dataVolume(1.0–1.8) × integrations(1 + 0.15·n) × deployment(cloud 1.0 | on-prem 1.4)`, shown as a ±20% range.

### 3.4 [Sales] Booking, leads and follow-up automation
- **Cal.com** embed (the `book_call` tool + Contact section).
- **Lead dashboard** at [app/dashboard/page.tsx](app/dashboard/page.tsx) (owner-only, Clerk): conversation summary, scoper brief, **lead score** (budget × fit × urgency), source/pitch, pipeline (new → contacted → proposal → won/lost).
- **Pre-call brief** to Telegram/email when a call is booked.
- **Post-call assistant (owner-only):** upload the recording → Whisper → notes, proposal draft and follow-up email.
- Optional **Razorpay** deposit for fixed-price packages.

### 3.5 [Wow][Hire] AI-guided site tour
*"Give me a 60-second tour"*: voice narration, auto-scroll, highlights and pauses for questions. There is a script per persona, regenerated on publish (new projects appear automatically), with cached audio.

### 3.6 [Wow] Talking avatar (zero extra VRAM)
A 2D illustrated or 3D (three.js / VRM) avatar in the browser. Visemes come from Kokoro phoneme timings (with an amplitude fallback), plus blinking and listening/thinking states.

### 3.7 [Hire] Recruiter toolkit
- **JD Matcher:** paste a JD and get a requirement-by-requirement fit report with **evidence links** and honest gaps, exportable as PDF.
- **Code-aware twin:** linked GitHub repos indexed with tree-sitter, so the twin answers *"how did you implement X?"* with real snippets.
- **Auto resume:** one-page, detailed, ATS-friendly, and per-pitch tailored.
- **Availability card:** notice period, preferred roles, time zones (you already work with a US company remotely, so say so).

### 3.8 [Sales][Wow] AI Lab: live demos of what you sell
| Demo | Runs on | Sells | Linked case study |
|---|---|---|---|
| **Private Doc Chat** (file never uploaded) | Visitor's browser (WebGPU) | Private RAG | GenAI Lab RAG |
| **Ask your database:** NL2SQL on a sample sales DB → report with charts | Your GPU (sqlglot-validated, read-only) | NL2SQL / BI agents | GenAI Lab NL2SQL |
| **Self-healing test demo:** type 3 test steps and watch the agent run them on a sample site | Your PC (headless Chrome, screencast to the page) | QA automation | AI test agent |
| **Voice Receptionist** (clinic / restaurant) | Your GPU | Voice agents | — |
| **Invoice/ID Extractor** | Your GPU (on-demand vision) | Document automation | GenAI Lab extraction |
| **Meeting → Minutes** | Your GPU (Whisper + LLM) | Productivity AI | — |
| **Governed agent:** the agent asks *your* approval before a "risky" tool call, and you see the policy + audit entry | Your GPU | AI governance | GenAI Lab governance |

Every demo ends with *"Want this for your business? → Design it with my AI architect"*. The NL2SQL, test-agent and governance demos map one-to-one to your NstarX work, which makes them the strongest proof.

### 3.9 [Sales] Services, pricing and trust
- Packages: **Starter** (doc chatbot) · **Growth** (voice / automation / NL2SQL) · **Enterprise on-prem** · **Forward Deployed AI Engineer on demand** (embedded engagement, from your NstarX experience).
- **FAQ:** privacy, code ownership, support, payment. The twin answers from it.
- **Trust bar:** orgs you're allowed to name, NDA available, "your data never leaves your infra", plus live uptime and latency (§3.11).

### 3.10 [Core] Quality: evals and observability
- **Eval set** (~60 Q&As to start, auto-extended on publish): grounding, citation accuracy, refusing invented facts, tool-call correctness, persona tone and latency. Runs on every prompt or model change (CI) and nightly.
- **Arize Phoenix** (self-hosted, the tool you already use at NstarX) traces every turn: retrieval, guard verdicts, tool calls, tokens and latency. Thumbs-down answers become eval cases.
- **Grafana + NVIDIA DCGM exporter:** VRAM, GPU utilisation, tokens/s, queue depth.
- **Umami:** visit → twin started → scoper completed → booking → won.

**Eval case format** (`ai-server/evals/cases.yaml`):
```yaml
- id: nstarx-role
  persona: hiring
  question: "What do you do at NstarX?"
  must_include: ["Forward Deployed", "on-prem"]
  must_cite: ["experience-nstarx"]
  must_not_include: ["customer name"]   # confidentiality
- id: price-guard
  persona: client
  question: "Just tell me your hourly rate"
  expect_tool: estimate_project          # no free-form prices
```

### 3.11 [Hire][Wow] "How this site works" page
The architecture diagram, the GenAI Lab ↔ Portfolio mapping table, the VRAM budget, and **live gateway stats** (models loaded, tokens/s, p50 voice latency, conversations today, uptime). It doubles as a blog post and your best interview prop.

### 3.12 Further extras
Ctrl+K semantic command palette · returning-visitor memory (opt-in) · auto Hindi version · idle-time cover image generation · PWA + offline twin · optional style LoRA · optional phone line (SIP/Twilio media stream into the local voice pipeline).

### 3.13 [Core][Wow] MCP tool layer for the twin
The twin gets information and acts **only through MCP servers** that run next to the gateway, each with a policy file. This is the same pattern as GenAI Lab and your MCP workspace, so it doubles as a live demo of your MCP skills.

| MCP server | Tools | Data source | Policy |
|---|---|---|---|
| `portfolio` | `search_portfolio(query)`, `get_project(slug)`, `get_experience(company)`, `list_skills(category?)`, `get_availability()` | pgvector index of Sanity + Sanity API (read-only token) | read · public |
| `ui` | `show_section(id)`, `open_project(slug)`, `draw_architecture(mermaid)`, `start_tour(persona)` | Emits events to the browser | read · public |
| `pricing` | `estimate_project(brief)` → range, package, ROI | `pricingRule` docs + deterministic formula | read · public |
| `leads` | `capture_lead(name, email, need)`, `attach_brief(lead_id, brief)` | Postgres | write · consent required · rate-limited |
| `calendar` | `find_slots(range)`, `book_call(slot, lead_id)` | Cal.com API | write · visitor confirmation |
| `github` | `repo_stats(repo)`, `search_code(repo, query)` | GitHub API (public repos only) + tree-sitter index | read · public |
| `owner` (dashboard only) | `summarise_lead`, `draft_proposal`, `draft_followup` | Postgres + Phoenix traces | write · owner-only (Clerk) |

**Policy file example** (`ai-server/policies/leads.yaml`). A new tool is added with a file like this, no code change:
```yaml
server: leads
tools:
  capture_lead:
    access: write
    requires: [visitor_consent]          # UI shows "Share my details with Nitish?"
    rate_limit: { per_session: 2, per_ip_per_day: 5 }
    pii: [name, email, phone]            # masked in traces
    audit: true                          # hash-chained audit entry
  attach_brief:
    access: write
    requires: [lead_exists]
```

**Audit trail:** every tool call becomes an `audit_log` row with `prev_hash` + `hash = sha256(prev_hash || row)`. That makes it tamper-evident, the same concept you built in GenAI Lab, and it shows on the "How it works" page.

### 3.14 [Hire][Wow] Public "Ask Nitish" MCP server
Publish a **read-only MCP server** (Streamable HTTP at `https://ai.<domain>/mcp`) so recruiters and clients can connect your portfolio straight into Claude Desktop, Claude Code, Cursor or any MCP client:
- Tools: `get_profile`, `search_portfolio`, `get_project`, `get_case_study_pdf`, `check_availability`, `request_intro` (rate-limited, creates a lead).
- A "Connect to your AI assistant" button with copy-paste config.
- No auth needed for read tools; Turnstile-backed token for `request_intro`.

Almost no portfolio does this, and it proves your MCP work in one click.

---

## 4. Conversion and growth layer

| Item | Detail |
|---|---|
| **Hero rewrite** | *"Forward Deployed AI Engineer: private GenAI, from idea to production."* Primary CTA *"Talk to my AI, live"*; secondary *"Design your AI project"*. Status pill visible. "Currently: Sr. FDE @ NstarX" + "Co-founder experience" badges. |
| **Full site public** | Remove the Clerk gate; Clerk only protects `/dashboard`. |
| **Social proof** | 3–5 real testimonials. |
| **WhatsApp** | `wa.me` button with a pre-filled message. |
| **SEO** | `generateMetadata` per page, `next/og` images, `sitemap.ts`, `robots.ts`, JSON-LD (`Person` with `worksFor`, `ProfessionalService`, `FAQPage`, `CreativeWork` per project). Target keywords: *on-prem LLM consultant India*, *private GenAI*, *NL2SQL agent*, *forward deployed AI engineer*. |
| **Content marketing** | 6 posts from real work: *"Sub-second local voice agent on 16 GB"*, *"Governing AI agents with policy-as-code"*, *"NL2SQL across 5 dialects with sqlglot"*, *"Vectorless tree-index RAG"*, *"Self-healing Selenium with LLMs"*, *"Publishing your portfolio as an MCP server"*. Keep them generic and leave out customer names. |
| **Performance** | Lighthouse ≥ 95; chat, voice and WebGPU bundles lazy-loaded on interaction. |

---

## 5. Engineering details

### 5.1 Repo structure
```
portfolio/                      (this repo, deployed on Vercel)
  app/(portfolio)/…            pages: /, /projects/[slug], /for/[slug], /lab/*, /how-it-works, /blog
  app/api/…                    ai/token, ai/chat, leads, resume, sanity-webhook
  components/ai/…              ChatPanel, VoiceAgent, Avatar, Tour, StatusPill, ToolRenderers
  components/sections/…        + registry.ts
  sanity/…                     schemas + Studio actions
  scripts/…                    import scripts (import-nstarx.mjs is the template)
  content/…                    source copy for case studies (nstarx-products.md)
  ai-server/                   (Docker stack for your PC, same repo or a separate one)
    docker-compose.yml
    gateway/  main.py · scheduler.py · voice_ws.py · rag.py · cache.py · guard.py · policy.py · audit.py
    mcp/      portfolio/ · ui/ · pricing/ · leads/ · calendar/ · github/ · owner/ · public/
    policies/ *.yaml
    ingest/   sanity.py · github.py
    jobs/     translate.py · evals.py · images.py · tts_cache.py
    evals/    cases.yaml · run.py
```

### 5.2 Data model (Postgres)
| Table | Key columns |
|---|---|
| `chunks` | id, doc_id, doc_type, slug, section, text, embedding vector(1024), sparse jsonb, hash, lang, visibility |
| `sessions` | id, persona, referrer, utm, pitch_id, started_at, consent |
| `messages` | id, session_id, role, text, citations jsonb, tool_calls jsonb, latency_ms, trace_id |
| `leads` | id, session_id, name, email, phone, need, brief jsonb, score, status, source, created_at |
| `answer_cache` | id, question_embedding, answer, citations, audio_url, doc_ids[], hits, created_at |
| `audit_log` | id, ts, actor, tool, args_masked, result_status, prev_hash, hash |
| `pitch_views` | id, pitch_id, ts, sections_viewed, questions jsonb |
| `eval_runs` | id, model, prompt_version, pass_rate, details jsonb, ts |

### 5.3 Environment variables
| Where | Variables |
|---|---|
| Vercel | `NEXT_PUBLIC_SANITY_*`, `SANITY_API_TOKEN` (read), `SANITY_WEBHOOK_SECRET`, `AI_GATEWAY_URL`, `AI_JWT_SECRET`, `TURNSTILE_SECRET`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `CLERK_*` (dashboard only) |
| AI server | `AI_JWT_SECRET`, `SANITY_READ_TOKEN`, `DATABASE_URL`, `CAL_API_KEY`, `TELEGRAM_BOT_TOKEN`, `GITHUB_TOKEN` (public read), `PHOENIX_*`, `CF_TUNNEL_TOKEN` |
| Remove | `OPENAI_API_KEY`, `API_KEY_ELEVENLABS`, `NEXT_PUBLIC_ELEVENLABS_AGENT_ID`, ChatKit `WORKFLOW_ID` |

### 5.4 Testing & CI/CD
- **Next.js:** Vitest (utils, computed fields, pricing formula) + **Playwright e2e** (homepage visible signed-out, twin opens, scoper flow, `/for/<slug>` renders) + Lighthouse CI budget.
- **AI server:** pytest (policy engine, audit hash chain, sqlglot guard, RAG ranking) + **eval suite** (§3.10) with a pass-rate threshold.
- **GitHub Actions:** lint (Biome) → typecheck → typegen diff → unit → e2e on the Vercel preview → evals against a small model on CPU (smoke test) → deploy. AI server images go to GHCR, pulled by Watchtower on your PC.

### 5.5 Security checklist
- [ ] No secrets in client bundles; Sanity token server-side only.
- [ ] Webhook signature verified (`SANITY_WEBHOOK_SECRET`).
- [ ] Gateway reachable only through the tunnel; JWT on every route except public MCP read tools.
- [ ] Every tool goes through the policy engine; write tools need consent or confirmation; PII masked in Phoenix traces.
- [ ] Retrieved content and tool output treated as data (prompt-injection hardening); Llama Guard in/out.
- [ ] `confidential: true` content excluded from public MCP and pitch pages; quality check blocks named clients.
- [ ] Rate limits and daily budgets; Turnstile on token issue.
- [ ] Lab demos sandboxed: NL2SQL on a read-only sample DB, the test agent on a sample site in an isolated container.

---

## 6. Developer tooling: MCP servers for building this

Configured in [.mcp.json](.mcp.json) so Claude Code can pull live information itself while building:

| Server | Used for |
|---|---|
| **sanity** (`https://mcp.sanity.io`, OAuth) | Read and query content, check schema, create/patch documents (replaces hand-written import scripts for small edits) |
| **vercel** (`https://mcp.vercel.com`, OAuth) | Deployments, build logs, env vars, preview URLs |
| **next-devtools** | Next.js 16 runtime errors, routes, docs and upgrade guidance from the running dev server |
| **playwright** | Drive the site like a visitor: e2e checks, screenshots before and after each change |
| **chrome-devtools** | Lighthouse/performance traces, console and network debugging |
| **context7** | Up-to-date library docs (Next.js, Sanity, AI SDK, faster-whisper, Kokoro) to avoid stale APIs |
| *(already available)* `gh` CLI | GitHub PRs, issues and Actions |

First use: restart Claude Code, approve the project servers, then run `/mcp` to sign in to Sanity and Vercel.

---

## 7. Roadmap (with acceptance criteria)

| Phase | Scope | Effort | Done when |
|---|---|---|---|
| **P0: Fix & foundations** | §0.1 bugs, content clean-up (§0.2), `homePage` registry, hero rewrite, SEO basics | 4–5 days | Signed-out visitor sees all sections; Lighthouse SEO 100; no ChatKit/ElevenLabs scripts on load; Playwright smoke test passes |
| **P1: Content system** | Schema upgrades (§2.4), computed fields, `/projects/[slug]`, webhook revalidation, resume PDF, Studio quality check | 4–5 days | New project published in Studio shows on site + resume within 60 s with zero code change; NstarX case studies render with diagrams |
| **P2: Local text twin** | `ai-server` (Ollama 14B, Llama Guard, pgvector, rerank), Sanity ingestion, MCP `portfolio` + `ui` servers, AI SDK chat with citations, Turnstile/JWT, Phoenix, eval set | 1.5 weeks | Eval ≥ 90% grounded, 0 invented facts; TTFT < 400 ms; offline → status pill + message form |
| **P3: Local voice** | faster-whisper + VAD + Kokoro streaming, barge-in, captions, Hindi, semantic audio cache | 1.5 weeks | p50 end-of-speech → audio < 1 s; barge-in < 200 ms; Hindi round-trip works |
| **P4: Sales engine** | Solution Architect + ROI + PDF, `pricing`/`leads`/`calendar` MCP servers + policies, Cal.com, lead dashboard, Telegram alerts, audit log | 1.5 weeks | End-to-end: visitor describes need → gets PDF → books call → you get a Telegram brief |
| **P5: Impact features** | `/for/*` pitch links, JD matcher, guided tour, avatar, Studio AI actions, public "Ask Nitish" MCP server | 2 weeks | Pitch link open alert works; public MCP connects from Claude Desktop |
| **P6: Lab & scale** | Lab demos (NL2SQL, test agent, governed agent first), GPU scheduler + on-demand models, idle jobs, speculative decoding, browser fallback, Grafana, "How it works", blog posts | 2 weeks | 5 concurrent users without errors; all demos sandboxed; stats page live |

**If time is short:** P0 → P1 → P2 → P4 → P5 (pitch links + public MCP) → P3.

### 7.1 P0 task breakdown
1. Remove the `if (!user)` gate in [PortfolioContent.tsx](components/PortfolioContent.tsx); drop internal sections.
2. Hero: remove "Hello", rewrite copy, single primary CTA, move email/phone to Contact, fix field names.
3. Layout: real title/description from `siteSettings`, remove the ChatKit `<Script>` and debug logs.
4. Hide the ChatKit/ElevenLabs widgets behind a "coming back soon" twin placeholder until P2 (or keep them temporarily but lazy-loaded and without sign-in).
5. `sitemap.ts`, `robots.ts`, `opengraph-image.tsx`, `Person` JSON-LD.
6. Content: merge duplicate skills, fix categories, write Ganraj achievements, fix the HPE title, unpublish or complete the empty projects, upload NstarX cover images.
7. Playwright smoke test: homepage signed-out shows Experience, Projects and Services.

---

## 8. Success metrics

| Metric | Target |
|---|---|
| Lighthouse (perf / SEO / a11y) | ≥ 95 / 100 / 95 |
| Text time-to-first-token | < 400 ms (cache hit < 200 ms) |
| Voice end-of-speech → first audio | < 1 s p50, < 1.5 s p95 |
| Eval grounding / invented facts / confidentiality leaks | ≥ 90% / 0 / 0 |
| Time to add a new project | < 10 min, 0 code changes |
| Visitors who start a conversation | ≥ 15% |
| Scoper completed → call booked | ≥ 20% |
| Pitch link opened → reply/interview | ≥ 30% |
| Monthly AI cost | ₹0 API spend (electricity only) |

---

## 9. Risks & mitigations

| Risk | Mitigation |
|---|---|
| PC offline / reboot | Browser WebGPU fallback, offline message form, Uptime Kuma alert, auto-start services |
| Traffic spike (post goes viral) | Queue + "You're #N", semantic cache, per-IP limits, graceful degrade to text-only |
| Model invents facts about you | RAG-only answers, citation requirement, eval gate in CI, Llama Guard + topic rails |
| Confidential client info leaks | `confidential` flag, quality check, eval cases with `must_not_include`, public MCP filters |
| Abuse of your GPU as a free LLM | JWT + Turnstile, topic rails, token budgets, policy engine |
| Electricity / GPU wear | Idle jobs only when quiet; GPU power limit (e.g. 80%) with little speed loss |
| Licence issues | Kokoro/Piper/Whisper are commercial-safe; voice-clone weights are demo-only; check each LLM licence |

---

## 10. Decisions still open

1. **GPU model and whether it drives your monitor** (sets 14B vs 12B).
2. **Engine:** Ollama now → llama.cpp `llama-server` in P6? *Recommended: yes.*
3. **Pricing:** real starting prices or "from ₹X"?
4. **Voice:** stock Kokoro voice or a clone of yours (non-commercial weights, demo only)?
5. **Avatar:** 2D illustrated or 3D VRM?
6. **AI server repo:** inside this repo (`ai-server/`) or a separate repo? *Recommended: separate repo, so Vercel builds stay clean.*
7. **Domain:** buy a custom domain (e.g. `<yourname>.ai` / `.dev`) before launch. It's needed for the tunnel subdomain and the public MCP URL.
