import {
  ArrowRight,
  Database,
  FileSearch,
  Mic,
  PenTool,
  ScanText,
  ShieldCheck,
  TestTubeDiagonal,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AskTwinButton } from "@/components/pitch/AskTwinButton";

export const metadata: Metadata = {
  title: "AI Lab: live demos",
  description:
    "Live demos of the AI systems I build, running on my own GPU: NL2SQL on a sample database, a governed agent, self-healing tests, an invoice reader, an AI solution architect, a job fit checker and a voice twin.",
  alternates: { canonical: "/lab" },
};

const DEMOS = [
  {
    href: "/lab/sql",
    icon: Database,
    title: "Ask your database",
    tag: "NL2SQL",
    text: "Plain-English questions become validated, read-only SQL on a sample sales database, with a chart and a summary.",
  },
  {
    href: "/lab/agent",
    icon: ShieldCheck,
    title: "Governed agent",
    tag: "Agents · governance",
    text: "A support agent that refunds and emails under a YAML policy: risky actions wait for your approval, every step is hash-chained.",
  },
  {
    href: "/lab/test",
    icon: TestTubeDiagonal,
    title: "Self-healing tests",
    tag: "QA agents",
    text: "A UI test survives a full redesign: the agent repairs broken selectors and writes a patch, but reports real bugs instead of hiding them.",
  },
  {
    href: "/lab/vision",
    icon: ScanText,
    title: "Invoice reader",
    tag: "Vision · model swap",
    text: "A local vision model reads an invoice and code checks every number. Watch the GPU swap models to make room.",
  },
  {
    href: "/architect",
    icon: PenTool,
    title: "AI solution architect",
    tag: "Agents · pricing",
    text: "Describe a business problem and get an architecture, phases and a price range as a PDF proposal.",
  },
  {
    href: "/match",
    icon: FileSearch,
    title: "Job fit checker",
    tag: "RAG · verification",
    text: "Paste a job description and get a requirement-by-requirement fit report where every claim links to evidence.",
  },
];

export default function LabPage() {
  return (
    <div className="container mx-auto max-w-5xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          Lab
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Try what I build
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Every demo here runs on one consumer GPU in my home, with the same
          guardrails and checks I use for enterprise clients.
        </p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        {DEMOS.map(({ href, icon: Icon, title, tag, text }) => (
          <Link
            key={href}
            href={href}
            className="group flex flex-col gap-3 rounded-2xl border p-6 transition hover:border-primary"
          >
            <div className="flex items-center justify-between">
              <Icon className="h-6 w-6 text-primary" />
              <span className="text-xs text-muted-foreground">{tag}</span>
            </div>
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">{text}</p>
            <span className="mt-auto inline-flex items-center gap-1 text-sm text-primary">
              Open{" "}
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
        <div className="flex flex-col gap-3 rounded-2xl border p-6">
          <div className="flex items-center justify-between">
            <Mic className="h-6 w-6 text-primary" />
            <span className="text-xs text-muted-foreground">RAG · voice</span>
          </div>
          <h2 className="text-xl font-semibold">Talk to my AI twin</h2>
          <p className="text-sm text-muted-foreground">
            Chat, or start a live voice call with local speech recognition and
            text-to-speech. Nothing goes to a cloud API.
          </p>
          <div className="mt-auto">
            <AskTwinButton label="Open the AI twin" />
          </div>
        </div>
      </div>
    </div>
  );
}
