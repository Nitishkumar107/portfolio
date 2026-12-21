/**
 * Short-lived, single-use tokens for the voice WebSocket.
 *
 * The browser connects to the gateway directly (audio can't go through a Vercel
 * function), so it can't send AI_GATEWAY_KEY. This server signs a ticket instead:
 *
 *   v1.<base64url(json{exp, ip, sid})>.<base64url(HMAC-SHA256(k, "v1." + payload))>
 *   k = HMAC-SHA256(AI_GATEWAY_KEY, "voice-token")
 *
 * Mirror of ai-server/gateway/voice/token.py; keep both in sync.
 */
import { createHmac, randomUUID } from "node:crypto";

export function signVoiceToken(
  gatewayKey: string,
  ip: string,
  ttlSeconds = 120,
): string {
  const payload = Buffer.from(
    JSON.stringify({
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
      ip,
      sid: randomUUID(),
    }),
  ).toString("base64url");
  const key = createHmac("sha256", gatewayKey).update("voice-token").digest();
  const sig = createHmac("sha256", key)
    .update(`v1.${payload}`)
    .digest("base64url");
  return `v1.${payload}.${sig}`;
}
