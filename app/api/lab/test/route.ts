import { z } from "zod";
import {
  clientIpFrom,
  GatewayError,
  isGatewayConfigured,
  startTestRun,
} from "@/lib/ai/gateway";

export const runtime = "nodejs";
export const maxDuration = 180;

const bodySchema = z.object({
  version: z.enum(["v1", "v2", "v3"]),
  heal: z.boolean(),
});

const json = (status: number, body: unknown) => Response.json(body, { status });

/** Lab demo: runs the checkout test on a release and streams each step back as NDJSON. */
export async function POST(request: Request) {
  if (!isGatewayConfigured())
    return json(503, { error: "The Lab is offline right now." });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "Invalid request" });
  try {
    const res = await startTestRun(
      parsed.data.version,
      parsed.data.heal,
      clientIpFrom(request),
    );
    return new Response(res.body, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    const status = error instanceof GatewayError ? error.status : 0;
    console.error("[lab/test] failed", error);
    if (status === 429)
      return json(429, {
        error: "Too many runs. Please wait a minute and try again.",
      });
    return json(502, { error: "The Lab is offline right now." });
  }
}
