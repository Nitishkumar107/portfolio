import { defineEnableDraftMode } from "next-sanity/draft-mode";
import { client } from "@/lib/client";
import { draftMode } from "next/headers";
import { redirect } from "next/navigation";

const enableDraftMode = defineEnableDraftMode({
  client: client.withConfig({
    token: process.env.SANITY_VIEWER_TOKEN,
  }),
});

export const GET = async (request: Request) => {
  if (process.env.NODE_ENV === "development") {
    const { searchParams } = new URL(request.url);
    if (!searchParams.get("secret")) {
      (await draftMode()).enable();
      return redirect("/");
    }
  }
  return await enableDraftMode.GET(request);
};
