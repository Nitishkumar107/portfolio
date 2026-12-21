export const runtime = "nodejs";

const GATEWAY_URL = (process.env.AI_GATEWAY_URL ?? "").replace(/\/+$/, "");
const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";

/** Live gateway stats for /how-it-works (aggregate numbers only, no visitor data). */
export async function GET() {
  if (!GATEWAY_URL || !GATEWAY_KEY) return Response.json({ online: false });
  try {
    const res = await fetch(`${GATEWAY_URL}/v1/stats`, {
      headers: { Authorization: `Bearer ${GATEWAY_KEY}` },
      signal: AbortSignal.timeout(5_000),
      cache: "no-store",
    });
    if (!res.ok) return Response.json({ online: false });
    return Response.json(
      { online: true, ...(await res.json()) },
      {
        headers: {
          "Cache-Control": "public, s-maxage=10, stale-while-revalidate=30",
        },
      },
    );
  } catch {
    return Response.json({ online: false });
  }
}
