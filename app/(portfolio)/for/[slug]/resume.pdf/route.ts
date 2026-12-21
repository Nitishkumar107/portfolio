import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { ResumeDocument } from "@/components/resume/ResumeDocument";
import { cachedMatch, getPitch } from "@/lib/pitch";
import { getResumeData } from "@/lib/resume";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The normal resume with the projects most relevant to this pitch moved to the top.
 * Facts are never rewritten: only the order changes.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const pitch = await getPitch((await params).slug);
  if (!pitch) return new Response("Not found", { status: 404 });
  try {
    const data = await getResumeData();
    const relevant = (cachedMatch(pitch)?.projects ?? []).map((p) =>
      p.title.toLowerCase(),
    );
    const rank = (title?: string | null) => {
      const i = relevant.indexOf((title ?? "").toLowerCase());
      return i === -1 ? relevant.length : i;
    };
    const tailored = {
      ...data,
      projects: [...data.projects].sort(
        (a, b) => rank(a.title) - rank(b.title),
      ),
    };
    const buffer = await renderToBuffer(
      createElement(ResumeDocument, {
        data: tailored,
        siteUrl: SITE_URL,
      }) as unknown as ReactElement<DocumentProps>,
    );
    const company = pitch.company.replace(/[^\w-]+/g, "-").slice(0, 40);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${(data.name || "resume").replace(/\s+/g, "-")}-Resume-${company}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex",
      },
    });
  } catch (error) {
    console.error("pitch resume failed:", error);
    return new Response("The resume is temporarily unavailable.", {
      status: 500,
    });
  }
}
