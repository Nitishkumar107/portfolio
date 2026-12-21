/**
 * Owner alerts by email through Resend's REST API.
 * Env: RESEND_API_KEY, LEAD_ALERT_EMAIL (your inbox), RESEND_FROM (optional).
 * Without a verified domain Resend only delivers to your own account address, which is
 * exactly what owner alerts need; the default sender works for that.
 */
import { SITE_URL } from "@/lib/site";
import type { Lead } from "./store";

const esc = (s: unknown) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  );

async function send(
  subject: string,
  html: string,
  replyTo?: string,
): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.LEAD_ALERT_EMAIL;
  if (!key || !to) {
    console.warn(
      "[leads] email alert skipped: RESEND_API_KEY or LEAD_ALERT_EMAIL not set",
    );
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from:
          process.env.RESEND_FROM || "Portfolio leads <onboarding@resend.dev>",
        to: [to],
        subject,
        html,
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok)
      console.error(
        "[leads] resend failed",
        res.status,
        (await res.text()).slice(0, 200),
      );
    return res.ok;
  } catch (error) {
    console.error("[leads] resend error", error);
    return false;
  }
}

function briefHtml(lead: Pick<Lead, "brief" | "estimate">): string {
  const b = lead.brief as
    | {
        title?: string;
        summary?: string;
        deployment?: string;
        phases?: { name: string; weeks: number }[];
        questions_for_call?: string[];
      }
    | undefined;
  if (!b) return "";
  const est = lead.estimate
    ? `<p><b>Estimate:</b> $${lead.estimate.low.toLocaleString("en-US")}–$${lead.estimate.high.toLocaleString("en-US")}${lead.estimate.custom ? " (beyond the standard package)" : ""}</p>`
    : "";
  return `<h3>${esc(b.title)}</h3><p>${esc(b.summary)}</p>
<p><b>Deployment:</b> ${esc(b.deployment)}</p>${est}
${b.phases?.length ? `<p><b>Phases:</b> ${b.phases.map((p) => `${esc(p.name)} (${p.weeks} wk)`).join(" → ")}</p>` : ""}
${b.questions_for_call?.length ? `<p><b>Ask on the call:</b></p><ul>${b.questions_for_call.map((q) => `<li>${esc(q)}</li>`).join("")}</ul>` : ""}`;
}

export function alertNewLead(lead: Omit<Lead, "_createdAt" | "status">) {
  const label =
    lead.source === "ai-architect" ? "AI architect brief" : "Contact form";
  return send(
    `New lead (${label}): ${lead.name}${lead.company ? `, ${lead.company}` : ""} · score ${lead.score}`,
    `<p><b>${esc(lead.name)}</b> &lt;${esc(lead.email)}&gt;${lead.company ? ` · ${esc(lead.company)}` : ""}</p>
${lead.message ? `<p style="white-space:pre-wrap">${esc(lead.message)}</p>` : ""}
${briefHtml(lead)}
<p><a href="${SITE_URL}/dashboard">Open the lead dashboard</a></p>`,
    lead.email,
  );
}

export function alertBooking(
  lead: Lead | null,
  booking: { start: string; title?: string; attendee: string; email: string },
) {
  const when = new Date(booking.start).toUTCString();
  return send(
    `Call booked: ${booking.attendee} · ${when}`,
    `<p><b>${esc(booking.attendee)}</b> &lt;${esc(booking.email)}&gt; booked <b>${esc(booking.title ?? "a call")}</b> for ${esc(when)}.</p>
${lead ? `<h2>Pre-call brief</h2>${lead.message ? `<p style="white-space:pre-wrap">${esc(lead.message)}</p>` : ""}${briefHtml(lead)}<p>Lead score: ${lead.score}</p>` : "<p>No earlier lead found for this email.</p>"}
<p><a href="${SITE_URL}/dashboard">Open the lead dashboard</a></p>`,
    booking.email,
  );
}

export function alertPitchOpen(
  pitch: { company: string; role?: string; slug: string; opens: number },
  device: string,
) {
  return send(
    `👀 ${pitch.company} opened your pitch${pitch.role ? ` (${pitch.role})` : ""}`,
    `<p>Your pitch link for <b>${esc(pitch.company)}</b>${pitch.role ? ` · ${esc(pitch.role)}` : ""} was just opened (${esc(device)}).</p>
<p>Total opens: ${pitch.opens}. Questions they ask your AI twin appear on the dashboard.</p>
<p><a href="${SITE_URL}/for/${esc(pitch.slug)}?preview=1">View the page</a> · <a href="${SITE_URL}/dashboard">Dashboard</a></p>`,
  );
}
