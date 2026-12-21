import type { Metadata } from "next";
import Link from "next/link";
import { TestLab } from "@/components/lab/TestLab";
import {
  fetchTestInfo,
  isGatewayConfigured,
  type TestInfo,
} from "@/lib/ai/gateway";

export const metadata: Metadata = {
  title: "Self-healing test agent demo",
  description:
    "A UI test written for one release runs on a redesign. When selectors break, an AI agent finds the intended element, verifies a stable selector and writes a patch. Real bugs are reported, never healed.",
  alternates: { canonical: "/lab/test" },
};

export const revalidate = 3600;

async function loadInfo(): Promise<TestInfo | null> {
  if (!isGatewayConfigured()) return null;
  try {
    return await fetchTestInfo();
  } catch {
    return null;
  }
}

const RULES = [
  [
    "Heal locators",
    "When a selector stops matching exactly one visible element, the model picks the element the step meant, using the step's intent.",
  ],
  [
    "Verify in code",
    "Code builds a stable selector for that element and checks it is unique, visible and the right kind before retrying.",
  ],
  [
    "Never heal assertions",
    "If the element is found but shows the wrong value, that's a product bug: reported with a screenshot, not patched.",
  ],
  [
    "Say when unsure",
    "No clear match means the step fails, instead of clicking something plausible.",
  ],
  [
    "Sealed browser",
    "Headless Chrome only ever sees the sample shop, served from memory. Every other request is blocked.",
  ],
];

export default async function TestLabPage() {
  const info = await loadInfo();
  return (
    <div className="container mx-auto max-w-6xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          <Link href="/lab" className="hover:underline">
            Lab
          </Link>{" "}
          · Self-healing tests
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Tests that fix their selectors, not their assertions
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          A checkout test was written for Release 1.0 of a sample shop. Run it
          on the redesign and watch an AI agent repair every broken selector,
          then run it on Release 2.1, which has a real bug, and see it refuse to
          paper over it.
        </p>
      </header>

      {info ? (
        <TestLab info={info} />
      ) : (
        <p className="rounded-2xl border bg-muted/30 p-6 text-muted-foreground">
          The Lab runs on my home GPU, which is offline right now. Please try
          again later, or{" "}
          <Link href="/architect" className="text-primary hover:underline">
            design your own testing setup
          </Link>{" "}
          with the AI architect.
        </p>
      )}

      <section className="mt-16 space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">
          The rules it follows
        </h2>
        <ol className="grid gap-4 md:grid-cols-5">
          {RULES.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border p-4">
              <p className="text-xs font-medium text-primary">
                {i + 1}. {title}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <p className="max-w-3xl text-sm text-muted-foreground">
          In production the same loop runs in CI against Selenium or Playwright
          suites: healed selectors come back as a pull request for a human to
          review, and every heal is logged so flaky areas of the UI show up over
          time.
        </p>
      </section>
    </div>
  );
}
