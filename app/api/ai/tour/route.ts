import { isGatewayConfigured } from "@/lib/ai/gateway";

export const runtime = "nodejs";
export const maxDuration = 120;

const GATEWAY_URL = (process.env.AI_GATEWAY_URL ?? "").replace(/\/+$/, "");
const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";

type Tour = {
  version: string;
  persona: string;
  steps: { section: string; text: string; duration: number }[];
};

/** GET ?persona=recruiter|client -> narrated tour script with audio URLs (proxied, the gateway stays private). */
export async function GET(request: Request) {
  const persona = new URL(request.url).searchParams.get("persona");
  if (persona !== "recruiter" && persona !== "client")
    return Response.json({ error: "unknown persona" }, { status: 400 });
  if (!isGatewayConfigured())
    return Response.json({ error: "offline" }, { status: 503 });
  try {
    const res = await fetch(`${GATEWAY_URL}/v1/tour/${persona}`, {
      headers: { Authorization: `Bearer ${GATEWAY_KEY}` },
      signal: AbortSignal.timeout(110_000),
      cache: "no-store",
    });
    if (!res.ok)
      return Response.json(
        { error: "unavailable" },
        { status: res.status === 503 ? 503 : 502 },
      );
    const tour = (await res.json()) as Tour;
    return Response.json(
      {
        version: tour.version,
        steps: tour.steps.map((s, i) => ({
          ...s,
          audio: `/api/ai/tour/audio?persona=${persona}&i=${i}&v=${tour.version}`,
        })),
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
        },
      },
    );
  } catch {
    return Response.json({ error: "offline" }, { status: 503 });
  }
}
