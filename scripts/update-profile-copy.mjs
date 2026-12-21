// One-off: P0 copy update for profile + site settings (2026-12-21). Usage: node scripts/update-profile-copy.mjs <backup.json>
import { createClient } from "@sanity/client";
import { config } from "dotenv";
import { writeFileSync } from "node:fs";
config({ path: ".env.local" }); config({ path: ".env" });
const client = createClient({ projectId: "6ifyprsg", dataset: "production", apiVersion: "2025-11-18", token: process.env.SANITY_API_TOKEN, useCdn: false });
const ids = ["singleton-profile", "singleton-siteSettings"];
const drafts = await client.fetch("*[_id in $ids]._id", { ids: ids.map((i) => `drafts.${i}`) });
if (drafts.length) throw new Error(`Drafts exist, publish or discard first: ${drafts}`);
const before = await client.fetch(`{
  "profile": *[_id=="singleton-profile"][0]{headLine, headlineAnimatedWords, shortBio},
  "settings": *[_id=="singleton-siteSettings"][0]{siteTitle, siteDescription}
}`);
writeFileSync(process.argv[2], JSON.stringify(before, null, 2));
const res = await client.transaction()
  .patch("singleton-profile", (p) => p.set({
    headLine: "Forward Deployed AI Engineer",
    headlineAnimatedWords: ["private GenAI platforms", "AI agents", "RAG & NL2SQL systems", "voice AI", "AI automation"],
    shortBio: "Senior Forward Deployed Engineer at NstarX. I take generative AI from idea to production on your own infrastructure: agents, RAG, NL2SQL and voice, with governance and evals built in. 7+ years across HPE, HCL, Cognizant and a co-founded AI venture.",
  }))
  .patch("singleton-siteSettings", (p) => p.set({
    siteTitle: "Nitish Kumar | Forward Deployed AI Engineer",
    siteDescription: "Private, on-prem GenAI (agents, RAG, NL2SQL, voice) from idea to production.",
  }))
  .commit();
console.log("Done", res.transactionId);
