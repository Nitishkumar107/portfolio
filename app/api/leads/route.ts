import { z } from "zod";
import { clientIpFrom } from "@/lib/ai/gateway";
import { alertNewLead } from "@/lib/leads/notify";
import { leadScore } from "@/lib/leads/score";
import { countRecentLeads, createLead, hashIp } from "@/lib/leads/store";
import { verifiedProposal } from "@/lib/proposal";

export const runtime = "nodejs";

const leadSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email().max(120),
  company: z.string().trim().max(100).optional().default(""),
  message: z.string().trim().max(4000).optional().default(""),
  consent: z.literal(true, { error: "Please agree to be contacted" }),
  website: z.string().max(0).optional(), // honeypot: real people never see this field
  proposal: z.record(z.string(), z.unknown()).optional(),
  sig: z.string().max(200).optional(),
});

const json = (status: number, body: unknown) => Response.json(body, { status });

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (body && typeof body === "object" && "website" in body && body.website) {
    return json(200, { ok: true }); // bot: pretend success, store nothing
  }
  const parsed = leadSchema.safeParse(body);
  if (!parsed.success)
    return json(400, {
      error: parsed.error.issues[0]?.message ?? "Invalid form",
    });
  const input = parsed.data;

  const proposal =
    input.proposal && input.sig
      ? verifiedProposal({ proposal: input.proposal, sig: input.sig })
      : null;
  if (input.proposal && !proposal)
    return json(400, {
      error: "This proposal has expired. Please generate it again.",
    });
  if (!proposal && input.message.length < 10)
    return json(400, { error: "Please write a short message" });

  const ipHash = hashIp(clientIpFrom(request));
  try {
    if ((await countRecentLeads(ipHash, 60)) >= 5) {
      return json(429, {
        error: "Too many messages from your network. Please email me directly.",
      });
    }
    const lead = {
      name: input.name,
      email: input.email,
      company: input.company || undefined,
      message: input.message || proposal?.intake.need,
      source: proposal ? ("ai-architect" as const) : ("contact-form" as const),
      score: leadScore({
        budget: proposal?.intake.budget,
        timeline: proposal?.intake.timeline,
        scoped: Boolean(proposal),
      }),
      brief: proposal
        ? {
            ...proposal.brief,
            intake: proposal.intake,
            proposalId: proposal.id,
          }
        : undefined,
      estimate: proposal
        ? {
            low: proposal.estimate.low,
            high: proposal.estimate.high,
            currency: proposal.estimate.currency,
            custom: proposal.estimate.custom,
          }
        : undefined,
      ipHash,
    };
    const id = await createLead(lead);
    await alertNewLead({ _id: id, ...lead });
    return json(200, { ok: true, leadId: id });
  } catch (error) {
    console.error("[leads] create failed", error);
    return json(500, {
      error:
        "Sorry, your message could not be saved. Please email me directly.",
    });
  }
}
