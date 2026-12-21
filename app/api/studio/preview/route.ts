import { createClient } from "next-sanity";
import { z } from "zod";
import { isOwner } from "@/lib/leads/owner";
import { gatewayPost, PREVIEW_PROJECTIONS } from "@/lib/studio";
import { apiVersion, dataset, projectId } from "@/sanity/env";

export const runtime = "nodejs";
export const maxDuration = 180;

const bodySchema = z.object({
  kind: z.enum(["project", "experience"]),
  id: z.string().regex(/^[\w.-]{1,128}$/),
  question: z.string().trim().min(3).max(500),
});

/** Studio "Ask the twin": answer a question using only this (draft) document. Owner only. */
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
  const { kind, id, question } = parsed.data;
  const token = process.env.SANITY_API_TOKEN;
  if (!token)
    return Response.json(
      { error: "SANITY_API_TOKEN is not set" },
      { status: 500 },
    );

  const sanity = createClient({
    projectId,
    dataset,
    apiVersion,
    token,
    useCdn: false,
    perspective: "drafts",
  });
  const publishedId = id.replace(/^drafts\./, "");
  const doc = await sanity.fetch<Record<string, unknown> | null>(
    `*[_id == $id][0]{ ${PREVIEW_PROJECTIONS[kind]} }`,
    { id: publishedId },
  );
  if (!doc)
    return Response.json(
      { error: "Save the document first, then ask again." },
      { status: 404 },
    );
  try {
    const out = await gatewayPost<{
      answer: string;
      notes: { n: number; title: string }[];
    }>("/v1/studio/preview", {
      kind,
      doc,
      question,
    });
    return Response.json(out);
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Preview failed" },
      { status: 502 },
    );
  }
}
