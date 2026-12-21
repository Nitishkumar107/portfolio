export const runtime = "nodejs";

const GATEWAY_URL = (process.env.AI_GATEWAY_URL ?? "").replace(/\/+$/, "");
const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";

/** Tour narration audio. Versioned URLs (?v=content hash), so it can be cached forever. */
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const persona = q.get("persona");
  const i = Number(q.get("i"));
  if (
    (persona !== "recruiter" && persona !== "client") ||
    !Number.isInteger(i) ||
    i < 0 ||
    i > 19
  ) {
    return new Response("bad request", { status: 400 });
  }
  if (!GATEWAY_URL) return new Response("offline", { status: 503 });
  try {
    const res = await fetch(`${GATEWAY_URL}/v1/tour/${persona}/${i}.wav`, {
      headers: { Authorization: `Bearer ${GATEWAY_KEY}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    if (!res.ok) return new Response("not found", { status: 404 });
    return new Response(res.body, {
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("offline", { status: 503 });
  }
}
