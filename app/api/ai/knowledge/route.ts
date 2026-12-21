import { getKnowledgePack } from "@/lib/ai/knowledge";

export const revalidate = 3600;

/** Public site content as retrieval chunks, for the in-browser twin used when the GPU is offline. */
export async function GET() {
  try {
    return Response.json(await getKnowledgePack(), {
      headers: {
        "Cache-Control":
          "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    console.error("[ai/knowledge] failed", error);
    return Response.json({ error: "Content unavailable" }, { status: 502 });
  }
}
