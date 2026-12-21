import {
  clientIpFrom,
  GatewayError,
  isGatewayConfigured,
} from "@/lib/ai/gateway";
import { buildProposal, intakeSchema } from "@/lib/proposal";

export const runtime = "nodejs";
export const maxDuration = 180;

const json = (status: number, body: unknown) => Response.json(body, { status });

export async function POST(request: Request) {
  if (!isGatewayConfigured())
    return json(503, { error: "The AI architect is offline right now." });
  const parsed = intakeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json(400, {
      error: parsed.error.issues[0]?.message ?? "Invalid request",
    });
  }
  try {
    const result = await buildProposal(parsed.data, clientIpFrom(request));
    if (!result.ok) {
      return json(422, {
        error:
          "I can't help with that request. Please describe a business problem you want to solve with AI.",
      });
    }
    return json(200, { proposal: result.proposal, sig: result.sig });
  } catch (error) {
    const status = error instanceof GatewayError ? error.status : 0;
    console.error("[architect] scope failed", error);
    if (status === 429)
      return json(429, {
        error: "Too many requests. Please wait a minute and try again.",
      });
    if (status === 503)
      return json(503, {
        error:
          "My GPU is busy with other visitors. Please try again in a minute.",
      });
    return json(502, {
      error:
        "The AI architect is offline right now. Please use the contact form instead.",
    });
  }
}
