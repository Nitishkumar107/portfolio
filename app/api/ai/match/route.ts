import { z } from "zod";
import {
  clientIpFrom,
  fetchMatch,
  GatewayError,
  isGatewayConfigured,
} from "@/lib/ai/gateway";
import { signPayload } from "@/lib/leads/sign";

export const runtime = "nodejs";
export const maxDuration = 180;

const bodySchema = z.object({
  text: z
    .string()
    .trim()
    .min(80, "Paste the full job description (at least a few lines)")
    .max(8000, "Please keep it under 8,000 characters"),
  company: z.string().trim().max(120).optional().default(""),
});

const json = (status: number, body: unknown) => Response.json(body, { status });

/** JD matcher: returns a fit report signed by the server (the PDF route only renders signed reports). */
export async function POST(request: Request) {
  if (!isGatewayConfigured())
    return json(503, { error: "The matcher is offline right now." });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json(400, {
      error: parsed.error.issues[0]?.message ?? "Invalid request",
    });
  try {
    const result = await fetchMatch(
      parsed.data.text,
      parsed.data.company,
      "jd",
      clientIpFrom(request),
    );
    if (!result.safe)
      return json(422, {
        error:
          "That doesn't look like a job description. Please paste a role you are hiring for.",
      });
    const report = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      company: parsed.data.company,
      match: result.match,
    };
    return json(200, { report, sig: signPayload(report) });
  } catch (error) {
    const status = error instanceof GatewayError ? error.status : 0;
    console.error("[match] failed", error);
    if (status === 429)
      return json(429, { error: "Too many requests. Please wait a minute." });
    if (status === 503)
      return json(503, {
        error:
          "My GPU is busy with other visitors. Please try again in a minute.",
      });
    return json(502, {
      error:
        "The matcher is offline right now. You can still download my resume.",
    });
  }
}
