import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { z } from "zod";
import { FitReportDocument } from "@/components/match/FitReportDocument";
import type { FitMatch } from "@/lib/ai/gateway";
import { verifyPayload } from "@/lib/leads/sign";
import { getResumeData } from "@/lib/resume";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

const bodySchema = z.object({
  report: z.record(z.string(), z.unknown()),
  sig: z.string().min(10).max(200),
});

type Report = {
  id: string;
  createdAt: string;
  company: string;
  match: FitMatch;
};

/** POST { report, sig } -> fit report PDF. Only reports signed by /api/ai/match are rendered. */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !verifyPayload(parsed.data.report, parsed.data.sig)) {
    return new Response("Invalid report", { status: 400 });
  }
  const report = parsed.data.report as unknown as Report;
  try {
    const { name, contact } = await getResumeData();
    const buffer = await renderToBuffer(
      createElement(FitReportDocument, {
        match: report.match,
        company: report.company,
        createdAt: report.createdAt,
        author: { name, email: contact.find((c) => c.includes("@")) },
        siteUrl: SITE_URL,
      }) as unknown as ReactElement<DocumentProps>,
    );
    const slug = (report.company || report.match.role || "role")
      .replace(/[^\w-]+/g, "-")
      .slice(0, 40);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${(name || "fit").replace(/\s+/g, "-")}-fit-${slug}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("fit report PDF failed:", error);
    return new Response("The report PDF is temporarily unavailable.", {
      status: 500,
    });
  }
}
