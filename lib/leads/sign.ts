/**
 * Proposals are computed on the server and signed, so the PDF route and lead capture
 * can trust a proposal sent back by the browser (nobody can forge a cheaper estimate
 * on your letterhead).
 */
import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const s = process.env.LEADS_SIGNING_SECRET || process.env.AI_GATEWAY_KEY;
  if (!s)
    throw new Error("LEADS_SIGNING_SECRET (or AI_GATEWAY_KEY) is not set");
  return s;
}

export function signPayload(payload: unknown): string {
  return createHmac("sha256", secret())
    .update(JSON.stringify(payload))
    .digest("base64url");
}

export function verifyPayload(payload: unknown, signature: string): boolean {
  const expected = Buffer.from(signPayload(payload));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
