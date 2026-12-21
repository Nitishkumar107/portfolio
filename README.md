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

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
