import { z } from "zod";
import {
  clientIpFrom,
  GatewayError,
  isGatewayConfigured,
  startVisionRun,
} from "@/lib/ai/gateway";

export const runtime = "nodejs";
export const maxDuration = 300;

const bodySchema = z.union([
  z.object({ sample: z.string().regex(/^[a-z0-9-]{1,40}$/) }),
  // base64 of an image the browser already shrank; the gateway re-checks type and size
  z.object({ image: z.string().min(100).max(4_300_000) }),
]);

const json = (status: number, body: unknown) => Response.json(body, { status });

/** Lab demo: reads an invoice image on the local vision model and streams progress as NDJSON. */
export async function POST(request: Request) {
  if (!isGatewayConfigured())
    return json(503, { error: "The Lab is offline right now." });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, { error: "Invalid request" });
  try {
    const res = await startVisionRun(parsed.data, clientIpFrom(request));
    return new Response(res.body, {
      headers: {
        "Content-Type": "application/x-ndjson; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
      },
    });
  } catch (error) {
    const status = error instanceof GatewayError ? error.status : 0;
    console.error("[lab/vision] failed", error);
    if (status === 429)
      return json(429, {
        error: "Too many reads. Please wait a minute and try again.",
      });
    if (status === 400)
      return json(400, {
        error: "Use a PNG, JPEG or WebP image up to 3 MB.",
      });
    return json(502, { error: "The Lab is offline right now." });
  }
}
