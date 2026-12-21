import { fetchVisionSample, isGatewayConfigured } from "@/lib/ai/gateway";

export const runtime = "nodejs";

/** Sample invoice images for the Vision Lab (served by the gateway, cached for a day). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!isGatewayConfigured() || !/^[a-z0-9-]{1,40}$/.test(id))
    return new Response("Not found", { status: 404 });
  try {
    const res = await fetchVisionSample(id);
    return new Response(res.body, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=86400, s-maxage=86400",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
