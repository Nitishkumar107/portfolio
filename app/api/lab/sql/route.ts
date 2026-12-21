import { z } from "zod";
import {
  clientIpFrom,
  fetchSqlAnswer,
  GatewayError,
  isGatewayConfigured,
} from "@/lib/ai/gateway";

export const runtime = "nodejs";
export const maxDuration = 180;

const bodySchema = z.object({
  question: z
    .string()
    .trim()
    .min(5, "Ask a question about the sample data")
    .max(300, "Please keep the question under 300 characters"),
});

const json = (status: number, body: unknown) => Response.json(body, { status });

/** Lab demo: question -> validated, read-only SQL on the sample sales DB -> rows, chart, insight. */
export async function POST(request: Request) {
  if (!isGatewayConfigured())
    return json(503, { error: "The Lab is offline right now." });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return json(400, {
      error: parsed.error.issues[0]?.message ?? "Invalid request",
    });
  try {
    const answer = await fetchSqlAnswer(
      parsed.data.question,
      clientIpFrom(request),
    );
    if (!answer.safe)
      return json(422, {
        error:
          "I can't run that one. Try a business question about the sample sales data.",
      });
    return json(200, answer);
  } catch (error) {
    const status = error instanceof GatewayError ? error.status : 0;
    console.error("[lab/sql] failed", error);
    if (status === 429)
      return json(429, {
        error: "Too many questions. Please wait a minute and try again.",
      });
    if (status === 503)
      return json(503, {
        error:
          "My GPU is busy with other visitors. Please try again in a minute.",
      });
    return json(502, { error: "The Lab is offline right now." });
  }
}
