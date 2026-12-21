// Imports the NstarX + Ganraj Group experience and 3 NstarX product case studies into Sanity.
// Source of truth for the wording: content/nstarx-products.md
//
//   node scripts/import-nstarx.mjs           -> dry run: prints what would change, writes nothing
//   node scripts/import-nstarx.mjs --apply   -> writes to the dataset (needs SANITY_API_TOKEN with write access)
//
// Safe to re-run: new docs use fixed _ids (createOrReplace), new skills use createIfNotExists,
// and the HCL entry is only patched (endDate/current), never replaced.

import { createClient } from "@sanity/client";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";

config({ path: ".env.local" });
config({ path: ".env" });

const APPLY = process.argv.includes("--apply");

const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "6ifyprsg",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: "2025-11-18",
  token: process.env.SANITY_API_TOKEN,
  useCdn: false,
});

// ---------- helpers ----------
const key = () => randomUUID().replace(/-/g, "").slice(0, 12);
const ref = (_ref) => ({ _type: "reference", _ref, _key: key() });
const blocks = (...paragraphs) =>
  paragraphs.map((text) => ({
    _type: "block",
    _key: key(),
    style: "normal",
    markDefs: [],
    children: [{ _type: "span", _key: key(), text, marks: [] }],
  }));

// ---------- skills ----------
// Existing skills in the dataset (looked up 2026-12-21).
const EXISTING = {
  python: "2a0e0324-fc7a-44d8-b593-a22c2b19d52d",
  fastapi: "T9Sj54TcwatLDDBSZGl2OK",
  kubernetes: "80ed00f8-bafb-487e-8cc7-dbafe6a79b6e",
  mcp: "fd1352ee-5ed8-4b1c-b97c-c757cd521ff2",
  langchain: "T9Sj54TcwatLDDBSZGl53o",
  docker: "94c68464-37f9-488c-b92f-5176457f1fb2",
  postgresql: "ZKrxEkkrINAw3g9CZ4p6iM",
  redis: "WerJMLV6jebHQOiQGCBRst",
  githubActions: "WerJMLV6jebHQOiQGCBS0j",
};

// New skills: fixed ids so re-runs don't duplicate.
const NEW_SKILLS = [
  { _id: "skill-nvidia-nim", name: "NVIDIA NIM", category: "ai-ml" },
  { _id: "skill-vllm", name: "vLLM", category: "ai-ml" },
  { _id: "skill-nemo-agent-toolkit", name: "NeMo Agent Toolkit", category: "ai-ml" },
  { _id: "skill-milvus", name: "Milvus", category: "database" },
  { _id: "skill-arize-phoenix", name: "Arize Phoenix", category: "ai-ml" },
  { _id: "skill-helm", name: "Helm", category: "devops" },
  { _id: "skill-argocd", name: "ArgoCD", category: "devops" },
  { _id: "skill-keycloak", name: "Keycloak", category: "security" },
  { _id: "skill-claude", name: "Claude", category: "ai-ml" },
  { _id: "skill-selenium", name: "Selenium", category: "testing" },
].map((s) => ({ _type: "skill", ...s }));

const S = {
  ...EXISTING,
  nim: "skill-nvidia-nim",
  vllm: "skill-vllm",
  nat: "skill-nemo-agent-toolkit",
  milvus: "skill-milvus",
  phoenix: "skill-arize-phoenix",
  helm: "skill-helm",
  argocd: "skill-argocd",
  keycloak: "skill-keycloak",
  claude: "skill-claude",
  selenium: "skill-selenium",
};

// ---------- experience ----------
const HCL_ID = "718a20d9-7bf9-4eab-b2d2-61d4aaf76445";

const nstarx = {
  _id: "experience-nstarx",
  _type: "experience",
  company: "NstarX",
  position: "Senior Forward Deployed Engineer & AI Architect",
  employmentType: "full-time", // TODO confirm
  location: "Remote (US-based company)",
  startDate: "2026-04-01",
  current: true,
  description: blocks(
    "Senior Forward Deployed Engineer at NstarX, embedded with enterprise customers to take generative AI from idea to production. I own the full loop (discovery, architecture, build, on-prem deployment and iteration with end users) and build reusable AI products for test automation and enterprise knowledge work.",
  ),
  responsibilities: [
    "Turn open-ended business asks into scoped, demo-able AI use cases, then harden them for production",
    "Architect and deploy GenAI platforms on customer infrastructure (NVIDIA DGX H200, Kubernetes)",
    "Debug on-site across GPU runtime, Kubernetes RBAC, model serving and image pipelines",
    "Build evaluation harnesses and tracing so every change is measured, not guessed",
    "Design for handover: new agents and tools onboard with a policy file, not code",
  ],
  achievements: [
    "Built and deployed a multi-tenant, fully on-prem GenAI platform on a customer's NVIDIA DGX H200 / Kubernetes infrastructure. Multiple AI use cases run on one platform with zero data leaving their network",
    "Delivered an agentic NL2SQL report generator that turns plain-English questions into validated multi-section HTML/PDF reports across 5 SQL dialects",
    "Implemented AI agent governance (policy-as-code, human approvals, tool-call guards, token budgets, tamper-evident audit trail), with every release gated by 360+ automated tests",
    "Built an AI test-automation agent that writes, runs and self-heals browser tests from plain-English steps, cutting an 8-hour testing effort to about 5 minutes",
    "Built a unified MCP workspace that lets teams chat across documents, Notion, SQL databases, GitHub and Jira with Claude",
  ],
  technologies: [S.nim, S.vllm, S.nat, S.mcp, S.kubernetes, S.milvus, S.python, S.fastapi, S.claude, S.selenium].map(ref),
};

const ganraj = {
  _id: "experience-ganraj-group",
  _type: "experience",
  company: "Ganraj Group",
  position: "Co-Founder & AI Product Lead",
  employmentType: "full-time", // TODO confirm
  location: "India", // TODO confirm city / remote
  startDate: "2025-01-01",
  endDate: "2026-03-31",
  current: false,
  description: blocks(
    "Co-founded the group's AI initiative and led AI product development, building AI tools and products used across Ganraj Group's businesses, from identifying use cases with business owners to shipping and iterating in production.",
  ),
  responsibilities: [
    "Identified high-value AI use cases across the group's businesses with business owners",
    "Owned AI product strategy, roadmap and delivery from idea to production",
    "Designed, built and shipped AI products used internally across the group",
  ],
  // TODO: add real achievements with numbers (products shipped, users, time/cost saved)
  achievements: [],
  // TODO: add the skills you actually used
  technologies: [],
};

// ---------- projects ----------
const projects = [
  {
    _id: "project-genai-lab",
    title: "GenAI Lab: Enterprise On-Prem GenAI Platform",
    slug: "genai-lab-on-prem-platform",
    tagline:
      "Production GenAI on a customer's own NVIDIA DGX H200 cluster: governed agents, NL2SQL reports and RAG, with zero data leaving the network.",
    category: "enterprise",
    order: 0,
    technologies: [S.nim, S.vllm, S.nat, S.mcp, S.kubernetes, S.milvus, S.fastapi, S.phoenix],
  },
  {
    _id: "project-ai-test-automation",
    title: "AI Self-Healing Test Automation Agent",
    slug: "ai-self-healing-test-automation",
    tagline:
      "Plain-English test steps become self-healing Selenium tests that run live in Chrome and fix their own failures. 8 hours of work → 5 minutes.",
    category: "ai-automation",
    order: 1,
    technologies: [S.claude, S.selenium], // add more in Studio once confirmed (see content file)
  },
  {
    _id: "project-mcp-workspace",
    title: "Unified MCP AI Workspace",
    slug: "unified-mcp-ai-workspace",
    tagline:
      "One Claude chat across docs, Notion, SQL databases, GitHub and Jira via MCP: answers, analysis and actions, with permissions and citations.",
    category: "productivity",
    order: 2,
    technologies: [S.claude, S.mcp], // add more in Studio once confirmed (see content file)
  },
].map(({ slug, technologies, ...p }) => ({
  _type: "project",
  ...p,
  slug: { _type: "slug", current: slug },
  featured: true,
  technologies: technologies.map(ref),
}));

// ---------- validate ----------
for (const p of projects) {
  if (p.tagline.length > 150) throw new Error(`Tagline too long (${p.tagline.length}): ${p.title}`);
  if (p.technologies.length > 8) throw new Error(`Max 8 technologies: ${p.title}`);
}

// ---------- run ----------
const hcl = await client.getDocument(HCL_ID);
if (!hcl) throw new Error(`HCL experience ${HCL_ID} not found`);

console.log(APPLY ? "APPLYING changes\n" : "DRY RUN (pass --apply to write)\n");
console.log(`skills    createIfNotExists: ${NEW_SKILLS.map((s) => s.name).join(", ")}`);
console.log(`experience createOrReplace:  ${nstarx.company} (${nstarx.startDate} → present)`);
console.log(`experience createOrReplace:  ${ganraj.company} (${ganraj.startDate} → ${ganraj.endDate})`);
console.log(`experience patch:            ${hcl.company} endDate ${hcl.endDate ?? "none"} → 2024-12-31, current ${hcl.current} → false`);
for (const p of projects) console.log(`project   createOrReplace:   ${p.title}`);

// Guard: never clobber Studio work. Stop if drafts exist; keep uploaded cover images / logos.
const ids = [nstarx._id, ganraj._id, ...projects.map((p) => p._id)];
const drafts = await client.fetch("*[_id in $ids]._id", { ids: ids.map((id) => `drafts.${id}`) });
if (drafts.length) throw new Error(`Unpublished Studio drafts exist, publish or discard first: ${drafts.join(", ")}`);
const existing = await client.fetch("*[_id in $ids]{_id, coverImage, companyLogo}", { ids });
for (const doc of [nstarx, ganraj, ...projects]) {
  const old = existing.find((e) => e._id === doc._id);
  if (old?.coverImage) doc.coverImage = old.coverImage;
  if (old?.companyLogo) doc.companyLogo = old.companyLogo;
}

if (!APPLY) process.exit(0);
if (!process.env.SANITY_API_TOKEN) throw new Error("SANITY_API_TOKEN missing");

const tx = client.transaction();
for (const s of NEW_SKILLS) tx.createIfNotExists(s);
tx.createOrReplace(nstarx);
tx.createOrReplace(ganraj);
for (const p of projects) tx.createOrReplace(p);
tx.patch(HCL_ID, (patch) => patch.set({ endDate: "2024-12-31", current: false }));
const res = await tx.commit();
console.log(`\nDone. Transaction ${res.transactionId}`);
