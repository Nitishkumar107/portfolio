/**
 * Issues a one-time ticket for a voice call: { url, token }.
 * The browser then opens the WebSocket straight to the gateway.
 */
import { clientIpFrom, fetchHealth } from "@/lib/ai/gateway";
import { signVoiceToken } from "@/lib/ai/voice-token";

export const dynamic = "force-dynamic";

const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";
// Where browsers reach the gateway (a public tunnel in production); defaults to AI_GATEWAY_URL.
const PUBLIC_URL = (
  process.env.AI_GATEWAY_PUBLIC_URL ||
  process.env.AI_GATEWAY_URL ||
  ""
).replace(/\/+$/, "");

const json = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  if (!GATEWAY_KEY || !PUBLIC_URL) return json(503, { error: "offline" });

  const health = await fetchHealth();
  if (health.status === "offline") return json(503, { error: "offline" });
  const voice = health.voice;
  if (!voice || voice.status !== "ready")
    return json(503, { error: "voice unavailable" });
  if (voice.sessions >= voice.max_sessions) return json(503, { error: "busy" });

  const wsUrl = `${PUBLIC_URL.replace(/^http/, "ws")}/v1/voice`;
  return json(200, {
    url: wsUrl,
    token: signVoiceToken(GATEWAY_KEY, clientIpFrom(request)),
  });
}
