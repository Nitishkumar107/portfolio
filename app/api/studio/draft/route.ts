import { z } from "zod";
import { isOwner } from "@/lib/leads/owner";
import { gatewayPost, toSanityPatch } from "@/lib/studio";

export const runtime = "nodejs";
export const maxDuration = 180;

const bodySchema = z.object({
  kind: z.enum(["project", "experience"]),
  notes: z
    .string()
    .trim()
    .min(40, "Paste at least a few sentences of notes")
    .max(12000),
});

/** Studio "Draft with AI": rough notes -> a patch for the open document. Owner only. */
export async function POST(request: Request) {
  if (!(await isOwner()))
    return Response.json(
      { error: "Sign in on the site as the owner first." },
      { status: 401 },
    );
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  try {
    const { fields } = await gatewayPost<{ fields: never }>(
      "/v1/studio/draft",
      parsed.data,
    );
    return Response.json({ set: toSanityPatch(parsed.data.kind, fields) });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Draft failed" },
      { status: 502 },
    );
  }
}
