import { fetchHealth } from "@/lib/ai/gateway";

export const dynamic = "force-dynamic";

/** Public status for the chat pill and call button (no model or VRAM details). */
export async function GET() {
  const health = await fetchHealth();
  return Response.json(
    {
      status: health.status,
      busy: (health.queue?.waiting ?? 0) > 0,
      // ready | busy | off: whether a voice call can start right now
      voice:
        health.status === "offline" || health.voice?.status !== "ready"
          ? "off"
          : health.voice.sessions >= health.voice.max_sessions
            ? "busy"
            : "ready",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
