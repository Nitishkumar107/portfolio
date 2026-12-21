"use server";

import { revalidatePath } from "next/cache";
import { isOwner } from "@/lib/leads/owner";
import { LEAD_STATUSES, type LeadStatus, updateLead } from "@/lib/leads/store";
import { generatePitch, listPitches } from "@/lib/pitch";

export async function updateLeadAction(formData: FormData) {
  if (!(await isOwner())) throw new Error("Not allowed");
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as LeadStatus;
  const notes = formData.get("notes");
  if (!/^[\w.-]{1,64}$/.test(id) || !LEAD_STATUSES.includes(status))
    throw new Error("Invalid input");
  await updateLead(id, {
    status,
    ...(typeof notes === "string" ? { notes: notes.slice(0, 2000) } : {}),
  });
  revalidatePath("/dashboard");
}

export async function regeneratePitchAction(formData: FormData) {
  if (!(await isOwner())) throw new Error("Not allowed");
  const id = String(formData.get("id") ?? "");
  const pitch = (await listPitches()).find((p) => p._id === id);
  if (!pitch) throw new Error("Pitch not found");
  await generatePitch(pitch);
  revalidatePath("/dashboard");
}
