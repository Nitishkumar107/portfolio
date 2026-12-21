import type { Metadata } from "next";
import { MatchTool } from "@/components/match/MatchTool";
import { ConnectMcpCard } from "@/components/mcp/ConnectMcpCard";
import { getResumeData } from "@/lib/resume";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Job fit checker",
  description:
    "Paste a job description and get an honest, requirement-by-requirement fit report with links to the evidence: real projects and roles, and plainly stated gaps.",
  alternates: { canonical: "/match" },
};

export default async function MatchPage() {
  const { contact, name } = await getResumeData();
  return (
    <main className="container mx-auto max-w-4xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          For recruiters and hiring managers
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Is this role a fit? Check in 30 seconds.
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Paste a job description. A local AI checks every requirement against
          my real roles and projects, links the evidence, and states the gaps
          plainly. No sales talk, no invented experience.
        </p>
      </header>
      <MatchTool email={contact.find((c) => c.includes("@"))} />
      <div className="mt-16">
        <ConnectMcpCard
          siteUrl={SITE_URL}
          firstName={name.split(" ")[0] || "me"}
        />
      </div>
    </main>
  );
}
