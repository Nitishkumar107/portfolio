// Imports the blog posts in content/blog/*.md into Sanity (type "blog").
// Markdown subset: frontmatter, "## " headings, paragraphs, "- " bullets, **bold**.
//
//   node scripts/import-blog-posts.mjs --covers          -> render covers to content/blog/covers/*.png
//   node scripts/import-blog-posts.mjs                   -> dry run: what would be written
//   node scripts/import-blog-posts.mjs --apply           -> write as Sanity drafts (review + Publish in Studio)
//   node scripts/import-blog-posts.mjs --apply --publish -> write as published documents
//
// Never overwrites: a post whose id or slug already exists is skipped.

import { randomUUID } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@sanity/client";
import { config } from "dotenv";

config({ path: ".env.local" });
config({ path: ".env" });

const DIR = "content/blog";
const COVERS = join(DIR, "covers");
const APPLY = process.argv.includes("--apply");
const PUBLISH = process.argv.includes("--publish");
const AUTHOR = { _type: "reference", _ref: "author-jane-doe" }; // the site's only author: Nitish Kumar
const CATEGORY = {
  _type: "reference",
  _ref: "category-technology",
  _key: "technology",
};

// ---------- markdown -> portable text ----------
const key = () => randomUUID().replace(/-/g, "").slice(0, 12);

function spans(text) {
  // **bold** only
  return text
    .split(/(\*\*[^*]+\*\*)/)
    .filter(Boolean)
    .map((part) =>
      part.startsWith("**")
        ? {
            _type: "span",
            _key: key(),
            text: part.slice(2, -2),
            marks: ["strong"],
          }
        : { _type: "span", _key: key(), text: part, marks: [] },
    );
}

const block = (text, extra = {}) => ({
  _type: "block",
  _key: key(),
  style: "normal",
  markDefs: [],
  children: spans(text),
  ...extra,
});

export function parse(file) {
  const raw = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing frontmatter`);
  const meta = {};
  for (const line of m[1].split("\n")) {
    const [, k, v] = line.match(/^(\w+):\s*(.*)$/) ?? [];
    if (!k) continue;
    meta[k] = v.startsWith("[")
      ? v
          .slice(1, -1)
          .split(",")
          .map((s) => s.trim())
      : v.replace(/^"(.*)"$/, "$1");
  }
  const content = [];
  for (const para of m[2].trim().split(/\n{2,}/)) {
    const lines = para.split("\n");
    if (lines.every((l) => l.startsWith("- "))) {
      for (const l of lines)
        content.push(block(l.slice(2), { listItem: "bullet", level: 1 }));
    } else if (para.startsWith("## ")) {
      content.push(block(para.slice(3), { style: "h2" }));
    } else {
      content.push(block(lines.join(" ")));
    }
  }
  const words = m[2].split(/\s+/).filter(Boolean).length;
  return { meta, content, words };
}

// ---------- covers ----------
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const coverHtml = (
  kicker,
  title,
) => `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;width:1600px;height:900px;font-family:'Segoe UI',system-ui,sans-serif;color:#f5f3ff;
background:radial-gradient(circle at 80% 20%,#6d28d9 0,#2e1065 45%,#0f0a1f 100%);display:flex;align-items:center}
.wrap{padding:0 120px;max-width:1250px}
.k{font-size:30px;letter-spacing:.18em;text-transform:uppercase;color:#c4b5fd;font-weight:600}
h1{font-size:96px;line-height:1.05;margin:28px 0 0;font-weight:800;letter-spacing:-.02em}
.f{position:absolute;left:120px;bottom:80px;font-size:28px;color:#ddd6fe}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.04) 1px,transparent 1px),
linear-gradient(90deg,rgba(255,255,255,.04) 1px,transparent 1px);background-size:80px 80px}
</style></head><body><div class="grid"></div><div class="wrap"><div class="k">${esc(kicker)}</div>
<h1>${esc(title)}</h1></div><div class="f">Nitish Kumar · notes from building local AI</div></body></html>`;

async function renderCovers(posts) {
  const { chromium } = await import("playwright-core");
  mkdirSync(COVERS, { recursive: true });
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 900 },
  });
  for (const { meta } of posts) {
    await page.setContent(coverHtml(meta.cover_kicker, meta.cover_title));
    await page.screenshot({ path: join(COVERS, `${meta.slug}.png`) });
    console.log(`cover: ${COVERS}/${meta.slug}.png`);
  }
  await browser.close();
}

// ---------- main ----------
const posts = readdirSync(DIR)
  .filter((f) => f.endsWith(".md"))
  .sort()
  .map((f) => parse(join(DIR, f)));

for (const { meta } of posts) {
  if (!meta.title || !meta.slug || !meta.excerpt)
    throw new Error(`missing title/slug/excerpt in ${meta.slug}`);
  if (meta.excerpt.length > 200)
    throw new Error(
      `${meta.slug}: excerpt is ${meta.excerpt.length} chars (max 200)`,
    );
}

if (process.argv.includes("--covers")) {
  await renderCovers(posts);
  process.exit(0);
}

const client = createClient({
  projectId: process.env.NEXT_PUBLIC_SANITY_PROJECT_ID || "6ifyprsg",
  dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || "production",
  apiVersion: "2025-11-18",
  token: process.env.SANITY_API_TOKEN,
  useCdn: false,
});

const now = Date.now();
for (const [i, { meta, content, words }] of posts.entries()) {
  const id = `blog-${meta.slug}`;
  const existing = await client.fetch(
    `*[_type == "blog" && (_id in [$id, "drafts." + $id] || slug.current == $slug)][0]._id`,
    { id, slug: meta.slug },
  );
  const readTime = Math.max(1, Math.round(words / 220));
  const summary = `${meta.slug}: ${content.length} blocks, ${words} words, ${readTime} min`;
  if (existing) {
    console.log(`skip (exists as ${existing}) ${summary}`);
    continue;
  }
  if (!APPLY) {
    console.log(`would write ${PUBLISH ? id : `drafts.${id}`}: ${summary}`);
    continue;
  }
  const png = readFileSync(join(COVERS, `${meta.slug}.png`));
  const asset = await client.assets.upload("image", png, {
    filename: `${meta.slug}.png`,
  });
  await client.create({
    _id: PUBLISH ? id : `drafts.${id}`,
    _type: "blog",
    title: meta.title,
    slug: { _type: "slug", current: meta.slug },
    excerpt: meta.excerpt,
    content,
    author: AUTHOR,
    categories: [CATEGORY],
    tags: meta.tags,
    // a minute apart, in file order, so the list order is stable
    publishedAt: new Date(now - i * 60_000).toISOString(),
    coverImage: {
      _type: "image",
      asset: { _type: "reference", _ref: asset._id },
      alt: meta.cover_title,
    },
    featured: false,
    readTime,
    status: "published",
  });
  console.log(`wrote ${PUBLISH ? id : `drafts.${id}`}: ${summary}`);
}
