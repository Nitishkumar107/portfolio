// Fills the case-study fields of the 3 NstarX projects (P1 schema).
// Only facts confirmed by the owner (see content/nstarx-products.md, items without ⚠️).
// aiNotes are intentionally NOT written while the Sanity dataset is public.
//
//   node scripts/import-nstarx-case-studies.mjs                     -> dry run
//   node scripts/import-nstarx-case-studies.mjs --apply <backup>    -> backup + write
//
// Only the fields below are set; title, slug, cover image etc. are untouched.
// ifRevisionId makes the write fail if a project was edited in Studio meanwhile.

import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@sanity/client";
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

const APPLY = process.argv.includes("--apply");
const BACKUP = process.argv[process.argv.indexOf("--apply") + 1];
if (APPLY && (!BACKUP || BACKUP.startsWith("--")))
  throw new Error("Usage: --apply <backup.json>");

const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "6ifyprsg",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: "2025-11-18",
  token: process.env.SANITY_API_TOKEN,
  useCdn: false,
});

// ---------- portable text helpers ----------
const key = () => randomUUID().replace(/-/g, "").slice(0, 12);
const span = (text, marks = []) => ({ _type: "span", _key: key(), text, marks });
const block = (children, extra = {}) => ({
  _type: "block",
  _key: key(),
  style: "normal",
  markDefs: [],
  children,
  ...extra,
});
const p = (text) => block([span(text)]);
/** Bullet with a bold lead-in: b("Model serving", "NVIDIA NIM ...") */
const b = (lead, text) =>
  block([span(`${lead}: `, ["strong"]), span(text)], {
    listItem: "bullet",
    level: 1,
  });
const result = (metric, value, context) => ({
  _type: "result",
  _key: key(),
  metric,
  value,
  ...(context && { context }),
});
const stack = (label, items) => ({ _type: "stackGroup", _key: key(), label, items });
const NSTARX = { _type: "reference", _ref: "experience-nstarx" };

// ---------- content ----------
const CASE_STUDIES = {
  "project-genai-lab": {
    role: "Sr. Forward Deployed Engineer & AI Architect",
    company: NSTARX,
    client: "Enterprise customer",
    confidential: true,
    problem:
      "An enterprise customer wanted generative AI across several teams but could not send its data to cloud LLM APIs. It had NVIDIA DGX and Kubernetes infrastructure, but no GenAI platform, no safe way to let AI agents use internal systems, and open-ended business asks rather than scoped use cases.",
    solution: [
      p("Embedded with the customer as their forward deployed engineer, I took GenAI from idea to production on their own NVIDIA DGX and Kubernetes infrastructure, owning discovery, architecture, build, deployment and iteration with end users."),
      b("Platform", "a multi-tenant GenAI stack with NVIDIA NIM and vLLM serving LLM, embedding, Llama Guard and Whisper speech models, behind an OpenAI-compatible LLM gateway, with NeMo Agent Toolkit orchestration and an MCP tools layer."),
      b("Agentic NL2SQL Report Generator", "a plain-English question becomes a validated multi-section HTML/PDF report with charts, across 5 SQL dialects (Vanna, sqlglot)."),
      b("RAG and document intelligence", "hybrid and vectorless tree-index retrieval, document extraction, and chat-with-documents."),
      b("AI agent governance", "built on Microsoft's Agent Governance Toolkit: policy-as-code per agent, human approvals, tool-call guards, token budgets and a tamper-evident audit trail."),
    ],
    results: [
      result("Customer data leaving the network", "0", "All models run on-prem"),
      result("SQL dialects in NL2SQL reports", "5"),
      result("Automated tests gating governance releases", "360+"),
      result("Use cases on one reusable platform", "Multiple", "NL2SQL reports, RAG, document AI, governed agents"),
    ],
    highlights: [
      "Turned open-ended business asks into scoped, demo-able use cases, then hardened them for production",
      "Debugged on customer infrastructure: GPU runtime on NVIDIA H200 clusters, RBAC, model serving, image pipelines",
      "Built evaluation harnesses and Arize Phoenix tracing so every change was measured, not guessed",
      "Designed for handover: new agents and tools onboard with a policy file, not code",
    ],
    architecture: `graph TD
  U[Business users and apps] --> KC[Keycloak SSO and RBAC]
  KC --> GW[OpenAI-compatible LLM gateway<br/>multi-tenant · token budgets]
  GW --> GOV[Agent governance<br/>policy-as-code · approvals · tool-call guards]
  GOV --> NAT[NeMo Agent Toolkit agents]
  NAT --> MCP[MCP tools layer]
  MCP --> DB[(Enterprise SQL databases<br/>5 dialects)]
  NAT --> NL2SQL[NL2SQL report agent<br/>Vanna · sqlglot · charts to HTML/PDF]
  NAT --> RAG[RAG and document intelligence<br/>hybrid + tree-index · NV-Ingest]
  RAG --> MIL[(Milvus)]
  GW --> SERVE[NVIDIA NIM / vLLM on DGX H200<br/>LLM · embeddings · Llama Guard · Whisper]
  GOV --> AUD[(Tamper-evident audit trail)]
  GW -.-> OBS[Arize Phoenix · Prometheus · Grafana]`,
    stackGroups: [
      stack("AI / LLM", ["NeMo Agent Toolkit", "NVIDIA NIM", "vLLM", "LangChain", "MCP", "Vanna", "sqlglot", "Whisper", "Llama Guard", "NeMo Guardrails", "NV-Ingest", "TruLens"]),
      stack("Data", ["Milvus", "PostgreSQL", "Redis"]),
      stack("Platform", ["Python", "FastAPI", "Docker", "Kubernetes", "Helm", "ArgoCD", "vcluster", "Keycloak", "GitHub Actions"]),
      stack("Infrastructure", ["NVIDIA DGX H200"]),
      stack("Observability", ["Arize Phoenix", "Prometheus", "Grafana"]),
    ],
  },

  "project-ai-test-automation": {
    company: NSTARX,
    confidential: true,
    problem:
      "Turning manual test cases into UI automation is slow: a tester knows what to test, but has to write and debug browser automation code for every step. For a typical suite that took a full working day.",
    solution: [
      p("An AI agent that turns test steps written in plain English into working browser automation, runs it, and repairs it on its own."),
      b("Plain-English input", "testers describe each step in normal language; no coding needed."),
      b("Code written by AI", "the agent writes the automation code for each step, using Claude and open-source code LLMs."),
      b("Live execution", "every step runs in Chrome through ChromeDriver, so the tester can watch each one happen."),
      b("Self-healing", "when a step fails, the agent corrects its own code and reruns it."),
    ],
    results: [
      result("Testing effort for one suite", "8 h → ~5 min"),
      result("Tester time saved", "~90%"),
    ],
    architecture: `graph TD
  T[Tester writes steps in plain English] --> GEN[Code-writing LLM<br/>Claude · open-source code models]
  GEN --> RUN[Run step in Chrome<br/>ChromeDriver]
  RUN -->|pass| NEXT[Next step · shown live]
  RUN -->|fail| FIX[Agent corrects its own code]
  FIX --> RUN
  NEXT --> DONE[Passing automated test]`,
    stackGroups: [
      stack("AI / LLM", ["Claude", "Open-source code LLMs"]),
      stack("Browser automation", ["Selenium", "ChromeDriver"]),
    ],
  },

  "project-mcp-workspace": {
    company: NSTARX,
    confidential: true,
    tagline:
      "One Claude chat across documents, Notion, SQL databases, GitHub and Jira, connected through MCP to find information and get work done.",
    problem:
      "Company knowledge is spread across documents, Notion, SQL databases, GitHub and Jira. Answering one question means opening several tools, and a generic chatbot can't see any of them.",
    solution: [
      p("A web platform where users connect their sources once and work with all of them through an integrated Claude chat."),
      b("Connect anything through MCP", "each source is reached through its own MCP server."),
      b("Sources", "uploaded documents, Notion, SQL servers, GitHub and Jira."),
      b("Chat that works", "Claude pulls information from the connected sources and helps users get their work done in one place."),
    ],
    results: [],
    architecture: `graph TD
  U[User] --> UI[Web chat UI]
  UI --> C[Claude]
  C --> M1[MCP: documents]
  C --> M2[MCP: Notion]
  C --> M3[MCP: SQL servers]
  C --> M4[MCP: GitHub]
  C --> M5[MCP: Jira]`,
    stackGroups: [
      stack("AI / LLM", ["Claude", "MCP"]),
      stack("Connected sources", ["Documents", "Notion", "SQL databases", "GitHub", "Jira"]),
    ],
  },
};

// ---------- run ----------
const ids = Object.keys(CASE_STUDIES);
const drafts = await client.fetch("*[_id in $ids]._id", {
  ids: ids.map((i) => `drafts.${i}`),
});
if (drafts.length)
  throw new Error(`Unpublished Studio drafts exist, publish or discard first: ${drafts.join(", ")}`);
const current = await client.fetch("*[_id in $ids]", { ids });
const missing = ids.filter((id) => !current.some((d) => d._id === id));
if (missing.length) throw new Error(`Projects not found: ${missing.join(", ")}`);
if (!(await client.fetch('defined(*[_id == "experience-nstarx"][0])')))
  throw new Error("experience-nstarx not found");

console.log(APPLY ? "APPLYING\n" : "DRY RUN (pass --apply <backup.json> to write)\n");
for (const doc of current) {
  const cs = CASE_STUDIES[doc._id];
  const fields = Object.keys(cs);
  const overwrites = fields.filter(
    (f) => doc[f] !== undefined && JSON.stringify(doc[f]) !== JSON.stringify(cs[f]),
  );
  console.log(`${doc.title}`);
  console.log(`  set: ${fields.join(", ")}`);
  console.log(`  solution bullets: ${cs.solution.length - 1} · results: ${cs.results.length} · stack groups: ${cs.stackGroups.length}`);
  if (overwrites.length) console.log(`  overwrites existing: ${overwrites.join(", ")}`);
}

if (!APPLY) process.exit(0);
if (!process.env.SANITY_API_TOKEN) throw new Error("SANITY_API_TOKEN missing");

writeFileSync(BACKUP, JSON.stringify(current, null, 2));
console.log(`\nBackup written: ${BACKUP}`);
const tx = client.transaction();
for (const doc of current) {
  const cs = { ...CASE_STUDIES[doc._id] };
  if (cs.results.length === 0) delete cs.results; // don't write empty arrays
  tx.patch(doc._id, (patch) => patch.ifRevisionId(doc._rev).set(cs));
}
const res = await tx.commit();
console.log(`Done. Transaction ${res.transactionId}`);
