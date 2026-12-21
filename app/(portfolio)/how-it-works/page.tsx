import type { Metadata } from "next";
import Link from "next/link";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { LiveStats } from "@/components/stats/LiveStats";

export const metadata: Metadata = {
  title: "How this site works",
  description:
    "This portfolio runs its own AI on one consumer GPU: chat, voice, safety, retrieval and agents, with no OpenAI or ElevenLabs. Architecture, design choices and live stats.",
  alternates: { canonical: "/how-it-works" },
};

const ARCHITECTURE = `flowchart LR
  v(["Visitor"]) --> site["Next.js site (Vercel)\\nSanity CMS · Clerk"]
  site -- "HTTPS + shared key" --> gw["AI gateway (FastAPI)\\nrate limits · priority queue · tracing"]
  v -. "voice: WebSocket\\nsigned single-use token" .-> gw
  subgraph gpu["One machine · RTX 5060 Ti 16 GB"]
    gw --> guard["Llama Guard 3 1B\\nsafety check"]
    gw --> rag["Hybrid retrieval\\nbge-m3 vectors + BM25"]
    gw --> llm["Qwen3 14B (Q4)\\nvia Ollama"]
    gw -. "swapped in on demand" .-> vl["Qwen3-VL 8B\\nvision + chat fallback"]
    gw --> stt["faster-whisper\\nlarge-v3-turbo"]
    gw --> tts["Kokoro TTS + Silero VAD\\n(CPU)"]
  end
  cms[("Sanity\\ncontent")] -- "publish webhook → re-index" --> rag
  site --> mcp["Public MCP server\\n/mcp"]`;

const MAPPING: [string, string, string][] = [
  [
    "Model serving",
    "Qwen3 14B on Ollama, derived models with fixed context sizes",
    "LLMs served on customer GPUs (NVIDIA DGX H200 class)",
  ],
  [
    "Safety",
    "Llama Guard on every input, in parallel with retrieval; fixed refusals",
    "Guardrails before anything reaches the model",
  ],
  [
    "Grounding",
    "Hybrid search (vectors + BM25), numbered citations, eval suite against invented facts",
    "RAG with evaluation harnesses",
  ],
  [
    "Agents and tools",
    "Solution architect, fit matcher and MCP server: the model only chooses, code computes prices and checks claims",
    "Governed agents with policies and audit",
  ],
  [
    "Observability",
    "OpenTelemetry spans for Arize Phoenix (switched on while tuning); live latency and throughput on this page",
    "Phoenix tracing so every change is measured",
  ],
  [
    "Capacity",
    "Two answers generated at once (flash attention, 8-bit KV cache); priority queue: voice, then chat, then demos, then background jobs; models swapped on demand when VRAM is short",
    "Multi-tenant scheduling on shared GPUs",
  ],
];

const CHOICES = [
  [
    "Why one 16 GB GPU?",
    "It proves the point I make to clients: useful, private AI does not need a cloud bill. A 14B model at 4-bit fits next to speech, safety and embeddings models.",
  ],
  [
    "Why can't the model invent prices or experience?",
    "It never writes numbers that matter. The architect picks options and code prices them from my published rates; the fit checker must cite a note, and code checks that the named tools appear in it.",
  ],
  [
    "What happens when the GPU box is off?",
    "The site is static-first: everything except the AI features keeps working. The chat offers a small model (Qwen2.5 1.5B) that runs on your own GPU through WebGPU, grounded on this site's public content, and your messages never leave your browser. Without WebGPU, it points you to the contact form.",
  ],
  [
    "Does it keep my data?",
    "Chats and voice audio aren't stored. Leads you choose to send go to a private dataset; job descriptions pasted into the fit checker aren't saved.",
  ],
];

export default function HowItWorksPage() {
  return (
    <main className="container mx-auto max-w-5xl px-6 py-12 md:py-20">
      <header className="mb-12 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          How this site works
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          A private AI stack on one consumer GPU
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          The chat twin, voice calls, solution architect, fit checker and guided
          tour all run on my own machine. No OpenAI, no ElevenLabs. Here is the
          architecture, the reasoning behind it, and live numbers from the
          gateway.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-bold">Live</h2>
        <LiveStats />
      </section>

      <section className="mt-16 space-y-4">
        <h2 className="text-2xl font-bold">Architecture</h2>
        <div className="overflow-x-auto rounded-3xl border bg-card/50 p-4">
          <MermaidDiagram chart={ARCHITECTURE} />
        </div>
      </section>

      <section className="mt-16 space-y-4">
        <h2 className="text-2xl font-bold">
          The same patterns I ship for enterprises, at home scale
        </h2>
        <div className="overflow-x-auto rounded-3xl border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40">
              <tr>
                <th className="p-4 font-semibold">Concern</th>
                <th className="p-4 font-semibold">This site</th>
                <th className="p-4 font-semibold">
                  <Link
                    href="/projects/genai-lab-on-prem-platform"
                    className="text-primary hover:underline"
                  >
                    Enterprise on-prem platform
                  </Link>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {MAPPING.map(([concern, here, there]) => (
                <tr key={concern}>
                  <td className="p-4 font-medium">{concern}</td>
                  <td className="p-4 text-muted-foreground">{here}</td>
                  <td className="p-4 text-muted-foreground">{there}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-16 space-y-6">
        <h2 className="text-2xl font-bold">Design choices</h2>
        <dl className="grid gap-6 md:grid-cols-2">
          {CHOICES.map(([q, a]) => (
            <div key={q} className="rounded-2xl border p-5">
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-2 text-sm text-muted-foreground">{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mt-16 rounded-3xl border bg-card/50 p-6 text-center md:p-10">
        <p className="text-lg">
          Want this pattern for your business?{" "}
          <Link
            href="/architect"
            className="font-semibold text-primary hover:underline"
          >
            Design your solution with my AI architect
          </Link>
          .
        </p>
      </section>
    </main>
  );
}
