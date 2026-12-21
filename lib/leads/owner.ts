import { currentUser } from "@clerk/nextjs/server";

/** True only for a signed-in Clerk user whose verified email is in OWNER_EMAILS (comma-separated). */
export async function isOwner(): Promise<boolean> {
  const allowed = (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!allowed.length) return false;
  const user = await currentUser();
  return Boolean(
    user?.emailAddresses.some(
      (e) =>
        e.verification?.status === "verified" &&
        allowed.includes(e.emailAddress.toLowerCase()),
    ),
  );
}
