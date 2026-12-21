import type { Metadata } from "next";
import { ArchitectWizard } from "@/components/architect/ArchitectWizard";
import { BUDGET_BANDS, TIMELINES } from "@/lib/leads/score";
import { USER_BANDS } from "@/lib/pricing";
import { DATA_TYPES, DEPLOYMENT_PREFS, INTEGRATIONS } from "@/lib/proposal";

export const metadata: Metadata = {
  title: "AI Solution Architect",
  description:
    "Describe your business problem and get an AI solution architecture, delivery plan and indicative price in under a minute, generated on a private GPU.",
  alternates: { canonical: "/architect" },
};

export default function ArchitectPage() {
  return (
    <main className="container mx-auto max-w-5xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          AI solution architect
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Describe your problem. Get an architecture, a plan and a price.
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Answer a few questions and my AI twin drafts a solution design,
          delivery phases and an indicative estimate based on my real service
          prices. It runs on my own GPU, so what you type is not sent to any AI
          company.
        </p>
      </header>
      <ArchitectWizard
        options={{
          users: Object.keys(USER_BANDS),
          data: [...DATA_TYPES],
          deployment: [...DEPLOYMENT_PREFS],
          integrations: [...INTEGRATIONS],
          timeline: [...TIMELINES],
          budget: [...BUDGET_BANDS],
        }}
        calLink={process.env.NEXT_PUBLIC_CALCOM_LINK ?? ""}
      />
    </main>
  );
}
