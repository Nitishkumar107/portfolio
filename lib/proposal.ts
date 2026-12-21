/**
 * AI architect proposals: intake -> local LLM brief -> deterministic price, ROI and diagram.
 * Server-only (signs with a secret). The browser gets { proposal, sig } and sends both back
 * for the PDF and for lead capture, which re-verify the signature.
 */
import { z } from "zod";
import { fetchScope, type ScopeBrief } from "@/lib/ai/gateway";
import { BUDGET_BANDS, TIMELINES } from "@/lib/leads/score";
import { signPayload, verifyPayload } from "@/lib/leads/sign";
import {
  type Estimate,
  estimateProject,
  onPremRoi,
  type Roi,
  USER_BANDS,
} from "@/lib/pricing";
import { client } from "@/sanity/lib/client";

export const DATA_TYPES = [
  "Documents and PDFs",
  "Databases",
  "Both",
  "Not sure",
] as const;
export const DEPLOYMENT_PREFS = [
  "Cloud is fine",
  "Must stay on our servers",
  "Not sure",
] as const;
export const INTEGRATIONS = [
  "Website",
  "WhatsApp",
  "Slack / Teams",
  "CRM",
  "ERP",
  "Documents / SharePoint",
  "Email",
  "Custom API",
] as const;

export const intakeSchema = z.object({
  need: z
    .string()
    .trim()
    .min(20, "Tell me a bit more (at least 20 characters)")
    .max(2000),
  industry: z.string().trim().max(80).optional().default(""),
  users: z.enum(Object.keys(USER_BANDS) as [string, ...string[]]),
  data: z.enum(DATA_TYPES),
  deployment: z.enum(DEPLOYMENT_PREFS),
  integrations: z
    .array(z.enum(INTEGRATIONS))
    .max(INTEGRATIONS.length)
    .default([]),
  timeline: z.enum(TIMELINES),
  budget: z.enum(BUDGET_BANDS),
});
export type Intake = z.infer<typeof intakeSchema>;

export type Proposal = {
  id: string;
  createdAt: string;
  intake: Intake;
  brief: ScopeBrief;
  service: { slug: string; title: string; price: string | null };
  estimate: Estimate;
  roi: Roi | null;
};

type Service = {
  slug: string;
  title: string;
  excerpt: string | null;
  price: string | null;
};

async function getServices(): Promise<Service[]> {
  return client.fetch(
    `*[_type == "service" && status == "active" && defined(slug.current)] | order(order asc){
      "slug": slug.current, title, excerpt, price }`,
    {},
    { next: { revalidate: 300 } },
  );
}

export type BuildResult =
  | { ok: true; proposal: Proposal; sig: string }
  | { ok: false; reason: "unsafe" };

export async function buildProposal(
  intake: Intake,
  clientIp: string,
): Promise<BuildResult> {
  const services = await getServices();
  const result = await fetchScope(
    {
      need: intake.need,
      industry: intake.industry || "not given",
      users: intake.users,
      data: intake.data,
      deployment: intake.deployment,
      integrations: intake.integrations.join(", ") || "none",
      timeline: intake.timeline,
      budget: intake.budget,
    },
    services.map(({ slug, title, excerpt }) => ({ slug, title, excerpt })),
    clientIp,
  );
  if (!result.safe) return { ok: false, reason: "unsafe" };

  const brief = result.brief;
  // A hard "stay on our servers" answer wins over the model's choice.
  if (
    intake.deployment === "Must stay on our servers" &&
    brief.deployment === "cloud"
  )
    brief.deployment = "on-prem";
  const service = services.find((s) => s.slug === brief.service) ?? services[0];
  const estimate = estimateProject({
    servicePrice: service?.price,
    complexity: brief.complexity,
    dataVolume: brief.data_volume,
    integrations: intake.integrations.length,
    deployment: brief.deployment,
  });
  const proposal: Proposal = {
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    intake,
    brief,
    service: {
      slug: service?.slug ?? "",
      title: service?.title ?? "AI solution",
      price: service?.price ?? null,
    },
    estimate,
    roi: onPremRoi(intake.users),
  };
  return { ok: true, proposal, sig: signPayload(proposal) };
}

export const signedProposalSchema = z.object({
  proposal: z.record(z.string(), z.unknown()),
  sig: z.string().min(10).max(200),
});

/** Returns the proposal only if it was produced by this server and not modified. */
export function verifiedProposal(input: {
  proposal: unknown;
  sig: string;
}): Proposal | null {
  return verifyPayload(input.proposal, input.sig)
    ? (input.proposal as Proposal)
    : null;
}
