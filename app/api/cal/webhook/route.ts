import { createHmac, timingSafeEqual } from "node:crypto";
import { alertBooking } from "@/lib/leads/notify";
import { addBooking, findLeadByEmail, getLead } from "@/lib/leads/store";

export const runtime = "nodejs";

type CalPayload = {
  triggerEvent: string;
  payload?: {
    uid?: string;
    title?: string;
    startTime?: string;
    endTime?: string;
    status?: string;
    attendees?: { name?: string; email?: string }[];
    metadata?: { leadId?: string };
    responses?: { notes?: { value?: string } };
  };
};

function validSignature(raw: string, header: string | null): boolean {
  const secret = process.env.CALCOM_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const expected = Buffer.from(
    createHmac("sha256", secret).update(raw).digest("hex"),
  );
  const given = Buffer.from(header.trim());
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Cal.com webhook (Settings -> Developer -> Webhooks), trigger BOOKING_CREATED. */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!validSignature(raw, request.headers.get("x-cal-signature-256"))) {
    return new Response("invalid signature", { status: 401 });
  }
  const event = JSON.parse(raw) as CalPayload;
  if (event.triggerEvent === "PING") return Response.json({ ok: true });
  const p = event.payload;
  const start = p?.startTime;
  if (event.triggerEvent !== "BOOKING_CREATED" || !p || !start)
    return Response.json({ ignored: true });

  const attendee = p.attendees?.[0] ?? {};
  try {
    const leadId = p.metadata?.leadId;
    let lead =
      leadId && /^[\w.-]{1,64}$/.test(leadId) ? await getLead(leadId) : null;
    if (!lead && attendee.email) lead = await findLeadByEmail(attendee.email);
    const booking = {
      uid: p.uid,
      start,
      end: p.endTime,
      title: p.title,
      status: p.status ?? "ACCEPTED",
    };
    if (lead) await addBooking(lead._id, booking);
    await alertBooking(lead, {
      start,
      title: p.title,
      attendee: attendee.name ?? "Someone",
      email: attendee.email ?? "",
    });
    return Response.json({ ok: true, matched: Boolean(lead) });
  } catch (error) {
    console.error("[cal] webhook failed", error);
    return new Response("error", { status: 500 });
  }
}
