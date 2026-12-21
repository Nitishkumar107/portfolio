import { type DocumentProps, renderToBuffer } from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { ProposalDocument } from "@/components/architect/ProposalDocument";
import { signedProposalSchema, verifiedProposal } from "@/lib/proposal";
import { getResumeData } from "@/lib/resume";
import { SITE_URL } from "@/lib/site";

export const runtime = "nodejs";

/** POST { proposal, sig } -> branded PDF. Only proposals signed by this server are rendered. */
export async function POST(request: Request) {
  const parsed = signedProposalSchema.safeParse(
    await request.json().catch(() => null),
  );
  const proposal = parsed.success ? verifiedProposal(parsed.data) : null;
  if (!proposal) return new Response("Invalid proposal", { status: 400 });
  try {
    const { name, headline, contact } = await getResumeData();
    const email = contact.find((c) => c.includes("@"));
    const buffer = await renderToBuffer(
      createElement(ProposalDocument, {
        proposal,
        author: { name, email, headline },
        siteUrl: SITE_URL,
      }) as unknown as ReactElement<DocumentProps>,
    );
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="AI-solution-proposal-${proposal.id.slice(0, 8)}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("proposal.pdf generation failed:", error);
    return new Response("Proposal PDF is temporarily unavailable.", {
      status: 500,
    });
  }
}
