/**
 * Leads live in a separate, PRIVATE Sanity dataset (LEADS_DATASET, default "leads"),
 * never in the public content dataset. Server-only: uses the write token.
 */
import { createHash } from "node:crypto";
import { createClient } from "next-sanity";
import { apiVersion, projectId } from "@/sanity/env";

export const LEADS_DATASET = process.env.LEADS_DATASET || "leads";

export const LEAD_STATUSES = [
  "new",
  "contacted",
  "call-booked",
  "proposal",
  "won",
  "lost",
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type LeadSource = "contact-form" | "ai-architect" | "mcp";

export type Booking = {
  uid?: string;
  start: string;
  end?: string;
  title?: string;
  status: string;
};

export type Lead = {
  _id: string;
  _createdAt: string;
  name: string;
  email: string;
  company?: string;
  message?: string;
  source: LeadSource;
  status: LeadStatus;
  score: number;
  brief?: Record<string, unknown>;
  estimate?: { low: number; high: number; currency: string; custom: boolean };
  bookings?: Booking[];
  notes?: string;
  ipHash?: string;
};

export function leadsClient() {
  const token = process.env.SANITY_API_TOKEN;
  if (!token) throw new Error("SANITY_API_TOKEN is not set");
  return createClient({
    projectId,
    dataset: LEADS_DATASET,
    apiVersion,
    token,
    useCdn: false,
    perspective: "raw",
  });
}

/** Store a salted hash, never the raw IP: enough to spot spam bursts, useless for tracking. */
export function hashIp(ip: string): string {
  const salt = process.env.AI_GATEWAY_KEY || process.env.SANITY_API_TOKEN || "";
  return createHash("sha256")
    .update(`${salt}:${ip}`)
    .digest("hex")
    .slice(0, 16);
}

export async function createLead(
  lead: Omit<Lead, "_id" | "_createdAt" | "status"> & { status?: LeadStatus },
) {
  const doc = await leadsClient().create({
    _type: "lead",
    status: "new",
    ...lead,
  });
  return doc._id;
}

export async function countRecentLeads(
  ipHash: string,
  sinceMinutes: number,
): Promise<number> {
  const since = new Date(Date.now() - sinceMinutes * 60_000).toISOString();
  return leadsClient().fetch(
    `count(*[_type == "lead" && ipHash == $ipHash && _createdAt > $since])`,
    { ipHash, since },
  );
}

export async function getLead(id: string): Promise<Lead | null> {
  return leadsClient().fetch(`*[_type == "lead" && _id == $id][0]`, { id });
}

export async function findLeadByEmail(email: string): Promise<Lead | null> {
  return leadsClient().fetch(
    `*[_type == "lead" && lower(email) == lower($email)] | order(_createdAt desc)[0]`,
    { email },
  );
}

export async function listLeads(limit = 200): Promise<Lead[]> {
  return leadsClient().fetch(
    `*[_type == "lead"] | order(_createdAt desc)[0...$limit]`,
    { limit },
  );
}

export async function addBooking(id: string, booking: Booking) {
  await leadsClient()
    .patch(id)
    .setIfMissing({ bookings: [] })
    .append("bookings", [
      { _key: booking.uid ?? crypto.randomUUID(), ...booking },
    ])
    .set({ status: "call-booked" })
    .commit();
}

export async function updateLead(
  id: string,
  patch: { status?: LeadStatus; notes?: string },
) {
  await leadsClient().patch(id).set(patch).commit();
}
