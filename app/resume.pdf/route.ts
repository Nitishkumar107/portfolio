import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { ResumeDocument } from "@/components/resume/ResumeDocument";
import { getResumeData } from "@/lib/resume";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
// Rendered on request from Sanity, cached at the edge for 5 minutes.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const data = await getResumeData();
    const buffer = await renderToBuffer(
      // ResumeDocument returns a <Document>; react-pdf's types want that element directly
      createElement(ResumeDocument, {
        data,
        siteUrl: SITE_URL,
      }) as unknown as ReactElement<DocumentProps>,
    );
    const download = new URL(request.url).searchParams.has("download");
    const filename = `${(data.name || "resume").replace(/\s+/g, "-")}-Resume.pdf`;

    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${filename}"`,
        "Cache-Control": "public, s-maxage=300, stale-while-revalidate=3600",
      },
    });
  } catch (error) {
    console.error("resume.pdf generation failed:", error);
    return new Response("Resume is temporarily unavailable.", { status: 500 });
  }
}
