import { z } from "zod";
import {
  type AuditEntry,
  agentDecide,
  agentMessage,
  agentVerify,
  clientIpFrom,
  GatewayError,
  isGatewayConfigured,
} from "@/lib/ai/gateway";

export const runtime = "nodejs";
export const maxDuration = 180;

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("message"),
    sessionId: z.string().max(64).nullable(),
    message: z
      .string()
      .trim()
      .min(2, "Type an instruction for the agent")
      .max(500, "Please keep it under 500 characters"),
  }),
  z.object({
    action: z.literal("decide"),
    sessionId: z.string().max(64),
    approve: z.boolean(),
  }),
  z.object({
    action: z.literal("verify"),
    entries: z.array(z.record(z.string(), z.unknown())).max(400),
  }),
]);

const json = (status: number, body: unknown) => Response.json(body, { status });

/** Lab demo: governed support agent (message, approve/reject, verify the audit chain). */
export async function POST(request: Request) {
  if (!isGatewayConfigured())
    return json(503, { error: "The Lab is offline right now." });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json(400, {
      error: parsed.error.issues[0]?.message ?? "Invalid request",
    });
  const ip = clientIpFrom(request);
  const body = parsed.data;
  try {
    if (body.action === "verify") {
      // entries go to the gateway's verifier as-is; it only hashes them
      return json(
        200,
        await agentVerify(body.entries as unknown as AuditEntry[], ip),
      );
    }
    if (body.action === "decide")
      return json(200, await agentDecide(body.sessionId, body.approve, ip));
    const view = await agentMessage(body.sessionId, body.message, ip);
    if (!view.safe)
      return json(422, {
        error:
          "The safety check stopped that message. Try an instruction for the support agent, like one of the tickets.",
      });
    return json(200, view);
  } catch (error) {
    const status = error instanceof GatewayError ? error.status : 0;
    console.error("[lab/agent] failed", error);
    if (status === 404)
      return json(404, {
        error: "This demo session expired. Start a new one.",
        expired: true,
      });
    if (status === 429)
      return json(429, {
        error: "Too many requests. Please wait a minute and try again.",
      });
    if (status === 503)
      return json(503, {
        error:
          "My GPU is busy with other visitors. Please try again in a minute.",
      });
    return json(502, { error: "The Lab is offline right now." });
  }
}
