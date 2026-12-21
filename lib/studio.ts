/**
 * Owner-only Studio helpers: AI drafting and twin preview (called by Studio document actions).
 * Server-only.
 */
const GATEWAY_URL = (process.env.AI_GATEWAY_URL ?? "").replace(/\/+$/, "");
const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";

export type DraftKind = "project" | "experience";

const key = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);

/** Plain paragraphs -> Portable Text blocks. */
export function toBlocks(paragraphs: string[]) {
  return paragraphs.map((text) => ({
    _type: "block",
    _key: key(),
    style: "normal",
    markDefs: [],
    children: [{ _type: "span", _key: key(), text, marks: [] }],
  }));
}

type ProjectDraft = {
  title: string;
  tagline: string;
  role: string;
  problem: string;
  solution: string[];
  results: { metric: string; value: string; context: string }[];
  highlights: string[];
  stackGroups: { label: string; items: string[] }[];
};
type ExperienceDraft = {
  description: string[];
  responsibilities: string[];
  achievements: string[];
};

/** Gateway draft -> a Sanity `set` patch. Empty values are left out so they don't wipe existing fields. */
export function toSanityPatch(
  kind: DraftKind,
  fields: ProjectDraft | ExperienceDraft,
): Record<string, unknown> {
  const set: Record<string, unknown> = {};
  if (kind === "experience") {
    const f = fields as ExperienceDraft;
    if (f.description.length) set.description = toBlocks(f.description);
    if (f.responsibilities.length) set.responsibilities = f.responsibilities;
    if (f.achievements.length) set.achievements = f.achievements;
    return set;
  }
  const f = fields as ProjectDraft;
  for (const k of ["title", "tagline", "role", "problem"] as const)
    if (f[k]) set[k] = f[k];
  if (f.solution.length) set.solution = toBlocks(f.solution);
  if (f.results.length)
    set.results = f.results.map((r) => ({
      _type: "result",
      _key: key(),
      ...r,
    }));
  if (f.highlights.length) set.highlights = f.highlights;
  if (f.stackGroups.length)
    set.stackGroups = f.stackGroups.map((g) => ({
      _type: "stackGroup",
      _key: key(),
      ...g,
    }));
  return set;
}

export async function gatewayPost<T>(path: string, body: unknown): Promise<T> {
  if (!GATEWAY_URL || !GATEWAY_KEY)
    throw new Error("The local AI gateway is not configured");
  const res = await fetch(`${GATEWAY_URL}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${GATEWAY_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(170_000),
    cache: "no-store",
  });
  if (res.status === 503)
    throw new Error("The GPU is busy. Try again in a minute.");
  if (!res.ok)
    throw new Error(`The AI gateway failed (${res.status}). Is it running?`);
  return res.json() as Promise<T>;
}

/** Same projections as the gateway's ingestion (ai-server/gateway/ingest_sanity.py). */
export const PREVIEW_PROJECTIONS: Record<DraftKind, string> = {
  project: `_id, title, "slug": slug.current, tagline, category, role, duration, client, confidential,
    visibility, problem, "solution": pt::text(solution), results[]{metric, value, context},
    stackGroups[]{label, items}, highlights, liveUrl, githubUrl, demoUrl, aiNotes,
    "company": company->company, "technologies": technologies[]->name`,
  experience: `_id, company, position, employmentType, roleType, location, startDate, endDate, current,
    "description": pt::text(description), responsibilities, achievements, aiNotes,
    "technologies": technologies[]->name`,
};
