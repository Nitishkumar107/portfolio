/**
 * Pitch links: private, personalised pages at /for/<slug>.
 *
 * A pitch lives in the private leads dataset. Its page content (headline, intro, fit
 * report, ranked projects) is generated once by the local LLM and cached on the document,
 * keyed by a hash of the description, so the page stays fast and keeps working when the
 * GPU is offline. Server-only.
 */
import { createHash } from "node:crypto";
import { type FitMatch, fetchMatch } from "@/lib/ai/gateway";
import { leadsClient } from "@/lib/leads/store";

export type Pitch = {
  _id: string;
  company: string;
  slug: string;
  kind: "job" | "client";
  contactName?: string;
  role?: string;
  description: string;
  headline?: string;
  intro?: string;
  active?: boolean;
  expiresAt?: string;
  generated?: string;
  generatedFrom?: string;
  opens?: { _key: string; at: string; device?: string; visitor?: string }[];
  questions?: { _key: string; at: string; text: string }[];
};

const FIELDS = `_id, company, "slug": slug.current, kind, contactName, role, description, headline, intro,
  active, expiresAt, generated, generatedFrom, opens, questions`;

export async function getPitch(slug: string): Promise<Pitch | null> {
  if (!/^[a-z0-9-]{3,80}$/.test(slug)) return null;
  try {
    const pitch = await leadsClient().fetch<Pitch | null>(
      `*[_type == "pitch" && slug.current == $slug && !(_id in path("drafts.**"))][0]{ ${FIELDS} }`,
      { slug },
      { cache: "no-store" },
    );
    if (!pitch || pitch.active === false) return null;
    if (pitch.expiresAt && new Date(pitch.expiresAt) < new Date()) return null;
    return pitch;
  } catch (error) {
    console.error("[pitch] load failed", error);
    return null;
  }
}

export async function listPitches(): Promise<Pitch[]> {
  return leadsClient().fetch(
    `*[_type == "pitch" && !(_id in path("drafts.**"))] | order(_createdAt desc){ ${FIELDS} }`,
  );
}

const sourceHash = (p: Pitch) =>
  createHash("sha256")
    .update(`${p.kind}\n${p.company}\n${p.role ?? ""}\n${p.description}`)
    .digest("hex")
    .slice(0, 16);

/** The cached generated content, or null if missing or the description changed since. */
export function cachedMatch(p: Pitch): FitMatch | null {
  if (!p.generated || p.generatedFrom !== sourceHash(p)) return null;
  try {
    return JSON.parse(p.generated) as FitMatch;
  } catch {
    return null;
  }
}

const inFlight = new Set<string>();

/** Generate (or refresh) a pitch's content with the local LLM and cache it on the document. */
export async function generatePitch(
  p: Pitch,
  clientIp = "pitch-generator",
): Promise<FitMatch | null> {
  if (inFlight.has(p._id)) return null;
  inFlight.add(p._id);
  try {
    const text = p.role ? `Role: ${p.role}\n\n${p.description}` : p.description;
    const result = await fetchMatch(
      text,
      p.company,
      p.kind === "job" ? "jd" : "need",
      clientIp,
    );
    if (!result.safe) return null;
    await leadsClient()
      .patch(p._id)
      .set({
        generated: JSON.stringify(result.match),
        generatedFrom: sourceHash(p),
      })
      .commit();
    return result.match;
  } catch (error) {
    console.error("[pitch] generation failed", error);
    return null;
  } finally {
    inFlight.delete(p._id);
  }
}

/** Coarse device label from the user agent; never stored in full. */
export function deviceOf(ua: string | null): string {
  if (!ua) return "unknown";
  if (
    /bot|crawl|spider|preview|slurp|facebookexternalhit|linkedinbot|slackbot|whatsapp|telegrambot/i.test(
      ua,
    )
  )
    return "link preview";
  const os = /iphone|ipad/i.test(ua)
    ? "iOS"
    : /android/i.test(ua)
      ? "Android"
      : /mac os/i.test(ua)
        ? "macOS"
        : /windows/i.test(ua)
          ? "Windows"
          : /linux/i.test(ua)
            ? "Linux"
            : "other";
  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /chrome\//i.test(ua)
      ? "Chrome"
      : /firefox\//i.test(ua)
        ? "Firefox"
        : /safari\//i.test(ua)
          ? "Safari"
          : "browser";
  return `${browser} on ${os}`;
}

/** Append an open; returns true if this is the first open in the last 30 minutes (worth an alert). */
export async function recordOpen(
  p: Pitch,
  open: { device: string; visitor: string },
): Promise<boolean> {
  const now = new Date();
  const recent = (p.opens ?? []).some(
    (o) => now.getTime() - new Date(o.at).getTime() < 30 * 60_000,
  );
  await leadsClient()
    .patch(p._id)
    .setIfMissing({ opens: [] })
    .append("opens", [
      {
        _key: crypto.randomUUID().slice(0, 12),
        at: now.toISOString(),
        ...open,
      },
    ])
    .commit();
  return !recent;
}

export async function recordQuestion(slug: string, text: string) {
  const id = await leadsClient().fetch<string | null>(
    `*[_type == "pitch" && slug.current == $slug][0]._id`,
    { slug },
  );
  if (!id) return;
  await leadsClient()
    .patch(id)
    .setIfMissing({ questions: [] })
    .append("questions", [
      {
        _key: crypto.randomUUID().slice(0, 12),
        at: new Date().toISOString(),
        text: text.slice(0, 300),
      },
    ])
    .commit();
}
