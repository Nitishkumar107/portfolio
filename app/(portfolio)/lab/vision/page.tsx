import type { Metadata } from "next";
import Link from "next/link";
import { VisionLab } from "@/components/lab/VisionLab";
import {
  fetchVisionInfo,
  isGatewayConfigured,
  type VisionInfo,
} from "@/lib/ai/gateway";

export const metadata: Metadata = {
  title: "Invoice reader demo: local vision model",
  description:
    "A local vision model reads an invoice into structured fields, then code checks every line, the tax and the total. Watch the GPU swap models on demand to make room.",
  alternates: { canonical: "/lab/vision" },
};

export const dynamic = "force-dynamic"; // shows which model is in VRAM right now

async function loadInfo(): Promise<VisionInfo | null> {
  if (!isGatewayConfigured()) return null;
  try {
    const info = await fetchVisionInfo();
    return info.enabled ? info : null;
  } catch {
    return null;
  }
}

const RULES = [
  [
    "Read, don't compute",
    "The vision model copies what is printed into a fixed JSON schema. It is told not to fix or calculate anything.",
  ],
  [
    "Check in code",
    "Every line, the subtotal, the tax at the printed rate and the total are recomputed. Mismatches show what the number should be.",
  ],
  [
    "Unreadable isn't wrong",
    "A value the model couldn't read is marked unchecked, not failed, so a blurry photo never turns into a false accusation.",
  ],
  [
    "Swap, don't cut off",
    "The 14B chat model and the vision model don't both fit in 16 GB. The swap waits for running answers, and chat keeps working on the 8B.",
  ],
  [
    "Private by default",
    "Uploads are shrunk in your browser, read in memory on my GPU and never stored or logged.",
  ],
];

export default async function VisionLabPage() {
  const info = await loadInfo();
  return (
    <div className="container mx-auto max-w-6xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          <Link href="/lab" className="hover:underline">
            Lab
          </Link>{" "}
          · Invoice reader
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Read an invoice, then check its maths
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          A local vision model turns an invoice image into structured data. Code
          then checks every number, so a vendor&apos;s mistake is caught instead
          of copied into your books. To make room in VRAM, the GPU swaps models
          on demand while you watch.
        </p>
      </header>

      {info ? (
        <VisionLab info={info} />
      ) : (
        <p className="rounded-2xl border bg-muted/30 p-6 text-muted-foreground">
          The Lab runs on my home GPU, which is offline right now. Please try
          again later, or{" "}
          <Link href="/architect" className="text-primary hover:underline">
            design your own document AI setup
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
          In production the same pattern handles purchase orders, receipts and
          bank statements: fields go straight to the ERP when every check
          passes, and anything that fails or can&apos;t be read goes to a person
          with the reason attached.
        </p>
      </section>
    </div>
  );
}
