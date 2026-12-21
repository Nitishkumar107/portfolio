import { fetchHealth } from "@/lib/ai/gateway";

export const dynamic = "force-dynamic";

/** Public status for the chat pill: online | degraded | offline (no model or VRAM details). */
export async function GET() {
  const health = await fetchHealth();
  return Response.json(
    { status: health.status, busy: (health.queue?.waiting ?? 0) > 0 },
    { headers: { "Cache-Control": "no-store" } },
  );
}
