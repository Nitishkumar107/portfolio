// Skills cleanup: merge duplicates, split combo skills, fix names and categories.
//
//   node scripts/cleanup-skills.mjs                    -> dry run: prints the plan, writes nothing
//   node scripts/cleanup-skills.mjs --apply <backup>   -> saves a JSON backup of every touched doc, then writes
//
// Safety:
// - Skill ids and names are checked against the dataset before anything happens.
// - Every reference to a removed skill (published docs AND drafts) is repointed first.
// - Patches use ifRevisionId, so a doc edited in Studio meanwhile makes the whole transaction fail.
// - Everything is one transaction, and Sanity refuses to delete a still-referenced doc.

import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createClient } from "@sanity/client";
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

const APPLY = process.argv.includes("--apply");
const BACKUP = process.argv[process.argv.indexOf("--apply") + 1];
if (APPLY && (!BACKUP || BACKUP.startsWith("--"))) {
  throw new Error("Usage: --apply <backup.json>");
}

const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "6ifyprsg",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: "2025-11-18",
  token: process.env.SANITY_API_TOKEN,
  useCdn: false,
  perspective: "raw", // include drafts
});

// ---------- the plan ----------
// Skills created if missing (targets of splits).
const CREATE = [
  { _id: "skill-llamaindex", _type: "skill", name: "LlamaIndex", category: "ai-ml" },
];

// Removed skill -> skill(s) that replace it. [expected name, ...replacement ids]
const MERGE = {
  "cf97377f-0727-4b79-9d66-3270ee182afd": ["FastAPI", "T9Sj54TcwatLDDBSZGl2OK"],
  "21a5db09-7eb4-47cd-b966-a9bce48a4d5f": ["TailwindCSS", "2d894d60-a182-4ac2-8969-13205ff27829"],
  "c8e0ffc2-6197-43e4-8148-0346575f4040": ["Chatgpt", "WerJMLV6jebHQOiQGCBOQd"],
  "4b312cac-d27d-4cdf-915f-96e0bafc0b87": ["Docker Compose", "94c68464-37f9-488c-b92f-5176457f1fb2"],
  // combo skills split into their parts
  "4b950e21-d7db-422e-beea-14025797b667": ["PostgreSQL/MongoDB", "ZKrxEkkrINAw3g9CZ4p6iM", "T9Sj54TcwatLDDBSZGl56Q"],
  "67c39fc0-2144-4f44-af13-b46c2b4418af": ["LangChain/LlamaIndex", "T9Sj54TcwatLDDBSZGl53o", "skill-llamaindex"],
  "f81ff56d-aa5d-4656-9ae9-76ac40afbbdb": ["TensorFlow/PyTorch", "T9Sj54TcwatLDDBSZGl4ps", "ZKrxEkkrINAw3g9CZ4p5fo"],
  "38c0e9e2-8def-4cba-b6b6-b73c89df0a4b": ["Cloud Platforms (AWS/GCP/Azure)", "yIv6f0Z11ksITVugO9S9vZ", "ZKrxEkkrINAw3g9CZ4p4Jc", "7489Higm7Cn3xLxnXEQbQm"],
};

// Renames on kept skills. id -> [expected current name, new name]
const RENAME = {
  "75a26c0e-afb8-4392-9cb0-ad7d8d06f91a": ["Github", "GitHub"],
  "c09ce8b1-bfa7-4824-9c6b-0c1893ebfb1f": ["AWS Bedrock ", "AWS Bedrock"],
  "4b49e57f-f07f-4988-8012-ec4774bf1e2a": ["LLaMA/Mistral/Codex", "Open-source LLMs (Llama, Mistral)"],
  "39c32852-ae23-4205-8b30-fddf8a41c921": ["clerk", "Clerk"],
  "b431ec38-330b-4b4c-8fa7-5055afca5228": ["N8N", "n8n"],
  "244ae5f5-28a3-4ff4-b308-1194d9ce8555": ["Comfy UI", "ComfyUI"],
  "619a82f8-5543-4127-9327-31ac91bcff19": ["Jira/Notion API", "Jira & Notion APIs"],
  "7fc110a7-723e-456b-812c-20a7912d6d29": ["Slack/Discord API", "Slack & Discord APIs"],
};

// Category fixes on kept skills. id -> [name, new category]
const RECATEGORISE = {
  "80ed00f8-bafb-487e-8cc7-dbafe6a79b6e": ["Kubernetes", "devops"],
  "1205fe2f-636b-48bf-8b2f-7ef94fa9cb34": ["Next.js", "frontend"],
  "6c07f9de-1d48-428f-9dd9-6fe18e071689": ["Airflow", "automation"],
  "7489Higm7Cn3xLxnXEQmLo": ["Flutter", "mobile"],
  "2a0e0324-fc7a-44d8-b593-a22c2b19d52d": ["Python", "backend"],
  "619a82f8-5543-4127-9327-31ac91bcff19": ["Jira/Notion API", "api"],
  "7fc110a7-723e-456b-812c-20a7912d6d29": ["Slack/Discord API", "api"],
  "57ff4f24-6df0-4653-b6a2-e32575c945f9": ["Sanity", "backend"],
  "244ae5f5-28a3-4ff4-b308-1194d9ce8555": ["Comfy UI", "ai-ml"],
  "601beca2-f47a-4cf2-b2db-33057f8e0702": ["ElevenLabs", "ai-ml"],
  "279712a0-9b6e-4d64-b77b-ff1f0d6edbfe": ["edge-tts", "ai-ml"],
  "fd1352ee-5ed8-4b1c-b97c-c757cd521ff2": ["MCP", "ai-ml"],
  "a8b930ac-f45f-438a-9bdb-344ceccd321a": ["Vercel AI SDK", "ai-ml"],
};

// ---------- helpers ----------
const key = () => randomUUID().replace(/-/g, "").slice(0, 12);
const baseId = (id) => id.replace(/^drafts\./, "");

/** Repoint refs to removed skills; splits expand inside arrays; dedupe refs per array. */
function rewrite(value) {
  if (Array.isArray(value)) {
    const out = [];
    const seenRefs = new Set();
    for (const item of value) {
      const targets =
        item && typeof item === "object" && item._ref && MERGE[item._ref]
          ? MERGE[item._ref].slice(1)
          : null;
      const expanded = targets
        ? targets.map((t, i) => ({ ...item, _ref: t, _key: i === 0 ? item._key : key() }))
        : [rewrite(item)];
      for (const x of expanded) {
        if (x && typeof x === "object" && x._ref) {
          if (seenRefs.has(x._ref)) continue; // drop duplicate reference
          seenRefs.add(x._ref);
        }
        out.push(x);
      }
    }
    return out;
  }
  if (value && typeof value === "object") {
    if (value._ref && MERGE[value._ref]) {
      return { ...value, _ref: MERGE[value._ref][1] }; // single ref field: first replacement
    }
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, rewrite(v)]),
    );
  }
  return value;
}

// ---------- validate against the dataset ----------
const skills = await client.fetch(`*[_type == "skill"]{_id, _rev, name, category}`);
const byId = new Map(skills.map((s) => [s._id, s]));
const problems = [];
const expectName = (id, name) => {
  const s = byId.get(id);
  if (!s) problems.push(`missing skill ${id} (${name})`);
  else if (s.name !== name) problems.push(`skill ${id}: expected "${name}", found "${s.name}"`);
};
for (const [id, [name, ...targets]] of Object.entries(MERGE)) {
  expectName(id, name);
  for (const t of targets) {
    if (!byId.has(t) && !CREATE.some((c) => c._id === t)) problems.push(`missing target ${t}`);
  }
}
for (const [id, [name]] of Object.entries(RENAME)) expectName(id, name);
for (const [id, [name]] of Object.entries(RECATEGORISE)) expectName(id, name);
if (problems.length) {
  console.error("Dataset does not match the plan, nothing changed:\n- " + problems.join("\n- "));
  process.exit(1);
}

// ---------- find referencing docs ----------
const removedIds = Object.keys(MERGE);
const referencing = await client.fetch(`*[references($ids)]`, {
  ids: removedIds,
});
const docs = referencing.filter((d) => !removedIds.includes(baseId(d._id)));

const name = (id) => byId.get(id)?.name ?? CREATE.find((c) => c._id === id)?.name ?? id;
const patches = [];
for (const doc of docs) {
  const changed = {};
  for (const [field, value] of Object.entries(doc)) {
    if (field.startsWith("_")) continue;
    const next = rewrite(value);
    if (JSON.stringify(next) !== JSON.stringify(value)) changed[field] = next;
  }
  if (Object.keys(changed).length) patches.push({ doc, changed });
}

// ---------- print plan ----------
console.log(APPLY ? "APPLYING\n" : "DRY RUN (pass --apply <backup.json> to write)\n");
console.log(`Skills now: ${skills.length}  →  after: ${skills.length - removedIds.length + CREATE.filter((c) => !byId.has(c._id)).length}\n`);
for (const c of CREATE) if (!byId.has(c._id)) console.log(`create     ${c.name} (${c.category})`);
for (const [id, [n, ...t]] of Object.entries(MERGE)) console.log(`remove     ${n.padEnd(34)} → ${t.map(name).join(" + ")}`);
for (const [id, [from, to]] of Object.entries(RENAME)) console.log(`rename     "${from}" → "${to}"`);
for (const [id, [n, cat]] of Object.entries(RECATEGORISE)) console.log(`category   ${n.padEnd(20)} ${byId.get(id).category} → ${cat}`);
console.log(`\nDocuments re-pointed: ${patches.length}`);
for (const { doc, changed } of patches) {
  const label = doc.title || doc.company || doc.name || doc.firstName || doc._id;
  const fields = Object.keys(changed).join(", ");
  const over = Object.values(changed).some((v) => Array.isArray(v) && v.length > 8);
  console.log(`  ${doc._type.padEnd(11)} ${String(label).slice(0, 45).padEnd(45)} [${fields}]${doc._id.startsWith("drafts.") ? " (draft)" : ""}${over ? "  ⚠ >8 technologies" : ""}`);
}

if (!APPLY) process.exit(0);
if (!process.env.SANITY_API_TOKEN) throw new Error("SANITY_API_TOKEN missing");

// ---------- backup + apply ----------
const removedDocs = await client.fetch(`*[_id in $ids]`, {
  ids: [...removedIds, ...removedIds.map((i) => `drafts.${i}`)],
});
const renamedDocs = await client.fetch(`*[_id in $ids]`, {
  ids: [...new Set([...Object.keys(RENAME), ...Object.keys(RECATEGORISE)])],
});
writeFileSync(
  BACKUP,
  JSON.stringify({ removedSkills: removedDocs, editedSkills: renamedDocs, referencingDocs: docs }, null, 2),
);
console.log(`\nBackup written: ${BACKUP}`);

const tx = client.transaction();
for (const c of CREATE) tx.createIfNotExists(c);
for (const { doc, changed } of patches) {
  tx.patch(doc._id, (p) => p.ifRevisionId(doc._rev).set(changed));
}
const skillEdits = {};
for (const [id, [, to]] of Object.entries(RENAME)) skillEdits[id] = { ...skillEdits[id], name: to };
for (const [id, [, cat]] of Object.entries(RECATEGORISE)) skillEdits[id] = { ...skillEdits[id], category: cat };
for (const [id, set] of Object.entries(skillEdits)) {
  tx.patch(id, (p) => p.ifRevisionId(byId.get(id)._rev).set(set));
}
for (const d of removedDocs) tx.delete(d._id);
const res = await tx.commit();
console.log(`Done. Transaction ${res.transactionId}`);
