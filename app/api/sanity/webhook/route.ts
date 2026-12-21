/**
 * Sanity webhook -> re-index the AI twin.
 *
 * Set up in sanity.io/manage -> API -> Webhooks:
 *   URL:     https://<site>/api/sanity/webhook
 *   Trigger: create, update, delete   Filter: !(_id in path("drafts.**"))
 *   Secret:  same value as SANITY_WEBHOOK_SECRET
 * The gateway only re-embeds chunks whose text changed, so this is cheap.
 */
import { isValidSignature, SIGNATURE_HEADER_NAME } from "@sanity/webhook";

const SECRET = process.env.SANITY_WEBHOOK_SECRET ?? "";
const GATEWAY_URL = (process.env.AI_GATEWAY_URL ?? "").replace(/\/+$/, "");
const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";

export async function POST(request: Request) {
  if (!SECRET)
    return Response.json({ error: "webhook not configured" }, { status: 503 });

  const body = await request.text();
  const signature = request.headers.get(SIGNATURE_HEADER_NAME) ?? "";
  if (!signature || !(await isValidSignature(body, signature, SECRET))) {
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }

  if (!GATEWAY_URL || !GATEWAY_KEY) {
    return Response.json({
      ok: true,
      indexed: false,
      reason: "gateway not configured",
    });
  }

  try {
    const res = await fetch(`${GATEWAY_URL}/v1/ingest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${GATEWAY_KEY}`,
        "X-Client-IP": "sanity-webhook",
      },
      signal: AbortSignal.timeout(50_000),
    });
    return Response.json(
      { ok: res.ok, indexed: res.ok },
      { status: res.ok ? 200 : 502 },
    );
  } catch {
    // The gateway may be offline (owner's PC asleep); it rebuilds on its next start anyway.
    return Response.json({
      ok: true,
      indexed: false,
      reason: "gateway offline",
    });
  }
}
