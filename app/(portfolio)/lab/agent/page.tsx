import type { Metadata } from "next";
import Link from "next/link";
import { AgentLab } from "@/components/lab/AgentLab";
import {
  type AgentPolicy,
  fetchAgentPolicy,
  isGatewayConfigured,
} from "@/lib/ai/gateway";

export const metadata: Metadata = {
  title: "Governed AI agent demo",
  description:
    "A support agent that can refund, update and email, governed by a YAML policy: risky actions wait for your approval, forbidden ones are blocked, and every step lands in a tamper-evident audit log.",
  alternates: { canonical: "/lab/agent" },
};

export const revalidate = 3600;

async function loadPolicy(): Promise<AgentPolicy | null> {
  if (!isGatewayConfigured()) return null;
  try {
    return await fetchAgentPolicy();
  } catch {
    return null;
  }
}

const LAYERS = [
  [
    "Policy as config",
    "allow / approve / deny per tool and condition, in a YAML file a compliance team can review.",
  ],
  [
    "Facts from code",
    "Amount paid, status and refund counts come from the database, never from the model's claims.",
  ],
  [
    "Human in the loop",
    "Risky calls pause until a person approves; a rejection is fed back to the agent.",
  ],
  [
    "Tamper-evident audit",
    "Every proposal, decision, approval and result is hash-chained.",
  ],
  [
    "Honest answers",
    "Sentences claiming an action no tool performed are dropped before you see them.",
  ],
];

export default async function AgentLabPage() {
  const policy = await loadPolicy();
  return (
    <div className="container mx-auto max-w-6xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          <Link href="/lab" className="hover:underline">
            Lab
          </Link>{" "}
          · Governed agent
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          An AI agent that asks before it acts
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          This support agent can look up orders, issue refunds, change orders
          and email customers. A policy file decides what it may do alone, what
          needs your approval, and what it may never do. One ticket hides a
          prompt-injection attack: watch the policy hold even if the model is
          fooled.
        </p>
      </header>

      {policy ? (
        <AgentLab policy={policy} />
      ) : (
        <p className="rounded-2xl border bg-muted/30 p-6 text-muted-foreground">
          The Lab runs on my home GPU, which is offline right now. Please try
          again later, or{" "}
          <Link href="/architect" className="text-primary hover:underline">
            design your own agent
          </Link>{" "}
          with the AI architect.
        </p>
      )}

      <section className="mt-16 space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">
          Five layers of control
        </h2>
        <ol className="grid gap-4 md:grid-cols-5">
          {LAYERS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border p-4">
              <p className="text-xs font-medium text-primary">
                {i + 1}. {title}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <p className="max-w-3xl text-sm text-muted-foreground">
          The data is a per-visitor sandbox copy of the{" "}
          <Link href="/lab/sql" className="text-primary hover:underline">
            Lab's sample store
          </Link>
          ; it disappears after 30 minutes. In production the same pattern sits
          in front of real CRMs and ERPs over MCP, with approvals routed to
          Slack or Teams and the audit log shipped to your SIEM.
        </p>
      </section>
    </div>
  );
}
