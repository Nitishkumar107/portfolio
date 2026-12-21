import { revalidateTag } from "next/cache";
import type { NextRequest } from "next/server";
import { parseBody } from "next-sanity/webhook";

// Called by a Sanity webhook on every publish, update or delete.
// In production, sanityFetch caches query results with no time limit and only Sanity Live
// (an open browser tab) clears them, so edits made while nobody is on the site never show.
// This clears every Sanity query result on the server instead; every sanityFetch call carries the "sanity" tag.

type WebhookBody = { _id?: string; _type?: string };

export async function POST(req: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) {
    return Response.json(
      { message: "SANITY_REVALIDATE_SECRET is not set" },
      { status: 500 },
    );
  }

  try {
    // Checks Sanity's signature header, then waits briefly so the next query sees the change
    const { isValidSignature, body } = await parseBody<WebhookBody>(
      req,
      secret,
      true,
    );
    if (!isValidSignature) {
      return Response.json({ message: "Invalid signature" }, { status: 401 });
    }

    // expire: 0 drops the cached results now, so the very next visit fetches fresh content
    revalidateTag("sanity", { expire: 0 });
    return Response.json({
      revalidated: true,
      type: body?._type ?? null,
      id: body?._id ?? null,
      now: Date.now(),
    });
  } catch (error) {
    console.error("revalidate webhook failed", error);
    return Response.json({ message: "Could not revalidate" }, { status: 400 });
  }
}
