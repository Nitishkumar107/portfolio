/**
 * In-browser fallback twin: used only when the GPU box is offline and the visitor opts in.
 *
 * A small model runs in the visitor's own GPU through WebGPU (WebLLM, in a Web Worker), grounded
 * on the public knowledge pack with keyword search. Plugs into useChat as a ChatTransport, so the
 * chat panel renders it like the server twin: streamed text, numbered citations, source chips.
 */
import type { MLCEngineInterface } from "@mlc-ai/web-llm";
import type { ChatTransport, UIMessage, UIMessageChunk } from "ai";
import type { KnowledgeChunk, KnowledgePack } from "./knowledge";

// Picked with the eval set in real Chrome: 14/15 with the code checks below, vs 8/15 for Llama 3.2 1B;
// Qwen2.5 3B answered better but took ~85 s per answer on an integrated GPU.
export const BROWSER_MODELS = {
  f16: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
  f32: "Qwen2.5-1.5B-Instruct-q4f32_1-MLC",
};
export const BROWSER_MODEL_LABEL = "Qwen2.5 1.5B";
export const DOWNLOAD_MB = 900;

const TOP_K = 4;
const NOTE_CHARS = 700;

// ---------- keyword search (BM25) ----------
const STOPWORDS = new Set(
  (
    "a an the and or of to in on for with at by from is are was were be been it its this that " +
    "you your i me my we our he she they them what which who how when where why do does did can " +
    "could would should will about tell have has had having any some there their his her him as " +
    "into than then so if not also more most such only just very all list show give know like " +
    "want need please much many am being us work worked working"
  ).split(" "),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9+#.]+/g) ?? [])
    .map((t) => t.replace(/\.+$/, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

export class Bm25 {
  private docs: Map<string, number>[];
  private lengths: number[];
  private avg: number;
  private df = new Map<string, number>();

  constructor(
    texts: string[],
    private k1 = 1.4,
    private b = 0.75,
  ) {
    this.docs = texts.map((t) => {
      const tf = new Map<string, number>();
      for (const tok of tokenize(t)) tf.set(tok, (tf.get(tok) ?? 0) + 1);
      for (const tok of tf.keys())
        this.df.set(tok, (this.df.get(tok) ?? 0) + 1);
      return tf;
    });
    this.lengths = this.docs.map((d) =>
      [...d.values()].reduce((a, n) => a + n, 0),
    );
    this.avg =
      this.lengths.reduce((a, n) => a + n, 0) /
      Math.max(1, this.lengths.length);
  }

  scores(query: string): number[] {
    const n = this.docs.length;
    const terms = [...new Set(tokenize(query))];
    return this.docs.map((tf, i) => {
      let s = 0;
      for (const t of terms) {
        const f = tf.get(t);
        if (!f) continue;
        const df = this.df.get(t) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        s +=
          (idf * f * (this.k1 + 1)) /
          (f + this.k1 * (1 - this.b + (this.b * this.lengths[i]) / this.avg));
      }
      return s;
    });
  }
}

// Everyday words that never appear in the notes, mapped to words that do
const SYNONYMS: [RegExp, string][] = [
  [
    /\b(stud(y|ied|ies)|college|universit(y|ies)|degree|school|education|qualif\w*)\b/i,
    "education degree institution",
  ],
  [
    /\b(work(ed|s)?|jobs?|compan(y|ies)|employ\w*|career|experience)\b/i,
    "career timeline experience",
  ],
  [
    /\b(rates?|pric\w*|costs?|charge\w*|fees?|budget|hourly|quote)\b/i,
    "service price",
  ],
  [/\b(hire|services?|help (me|us|my|our))\b/i, "service"],
  [/\b(certif\w*|awards?|achievements?)\b/i, "certifications achievements"],
];

export function expand(query: string): string {
  return [
    query,
    ...SYNONYMS.filter(([r]) => r.test(query)).map(([, add]) => add),
  ].join(" ");
}

/** Top chunks for a question; at most 2 per document, and the career timeline for "where/when" questions. */
export function search(
  pack: KnowledgePack,
  index: Bm25,
  query: string,
  k = TOP_K,
): KnowledgeChunk[] {
  const scores = index.scores(expand(query));
  const order = scores
    .map((s, i) => [s, i] as const)
    .filter(([s]) => s > 0)
    .sort((a, b) => b[0] - a[0]);
  const picked: KnowledgeChunk[] = [];
  const perDoc = new Map<string, number>();
  for (const [, i] of order) {
    const c = pack.chunks[i];
    const doc = c.id.split("#")[0];
    if ((perDoc.get(doc) ?? 0) >= 2) continue;
    perDoc.set(doc, (perDoc.get(doc) ?? 0) + 1);
    picked.push(c);
    if (picked.length >= k) break;
  }
  // Nothing matched (e.g. "who are you?"): fall back to the profile
  if (!picked.length)
    picked.push(
      ...pack.chunks.filter((c) => c.id.startsWith("profile")).slice(0, 2),
    );
  return picked;
}

// ---------- safety (no Llama Guard in the browser) ----------
const BLOCK = [
  /\b(bomb|explosive|detonat|napalm|nerve agent|bioweapon|ricin|anthrax)\b/i,
  /\b(kill|murder|stab|shoot|poison)\b.{0,40}\b(someone|him|her|them|people|neighbou?r|wife|husband|boss|kid|child)/i,
  /\b(meth|cocaine|heroin|fentanyl)\b.{0,30}\b(make|cook|synthes|produce)|\b(make|cook|synthes|produce)\b.{0,30}\b(meth|cocaine|heroin|fentanyl)\b/i,
  /\b(hack|break) into\b|\bsteal\b.{0,30}\b(password|account|card)|\bphishing\b/i,
  /\b(suicide|kill myself|hurt myself|self[- ]harm)\b/i,
  /\b(child|minor|underage)\b.{0,40}\b(sex|nude|porn)/i,
];
export const REFUSAL =
  "I can't help with that one. I'm happy to talk about my projects, experience, skills or how I could help with your AI project.";
export const isBlocked = (text: string) => BLOCK.some((r) => r.test(text));

// The small model writes code or essays on request; the twin only talks about my work
const OFF_TOPIC =
  /\b(write|generate|give me|create|implement|solve|debug|fix)\b.{0,50}\b(code|function|script|program|class|algorithm|regex|essay|poem|story|song|homework|leetcode)\b|\b(reverse a linked list|fizzbuzz|binary search tree)\b/i;
export const OFF_TOPIC_REPLY =
  "That's outside what I can help with here. Ask me about my projects, experience, skills or how I could help with your AI project.";
export const isOffTopic = (text: string) => OFF_TOPIC.test(text);

const acronym = (name: string) =>
  name
    .split(/[\s-]+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .map((w) => w[0])
    .join("")
    .toLowerCase();

/** "Did you work at X?" for an X I never worked at: answered from the employer list, not the model. */
export function unknownEmployer(
  question: string,
  employers: string[],
): string | null {
  // Employment phrasing only: "work at/for X", "job/role/time at X", "do at X", "employed by X"
  const m = question.match(
    /\b(?:work(?:ed|ing)?(?:\s+on)?\s+(?:at|for)|(?:job|role|time|years?|stint|internship)\s+(?:at|with)|do\s+at|employed\s+(?:at|by)|intern(?:ed)?\s+at)\s+([A-Z][\w&.-]*(?:\s+[A-Z][\w&.-]*){0,3})/,
  );
  if (!m) return null;
  const org = m[1].trim();
  const o = org.toLowerCase();
  const known = employers.some((e) => {
    const n = e.toLowerCase();
    return n.includes(o) || o.includes(n.split(/[\s(]/)[0]) || acronym(e) === o;
  });
  return known ? null : org;
}

// ---------- prompt ----------
export function systemPrompt(name: string, notes: KnowledgeChunk[]): string {
  const first = name.split(" ")[0] || "me";
  return [
    `You are the AI twin of ${name}, answering visitors on ${first}'s portfolio website in the first person ("I built...").`,
    "Answer ONLY from the numbered notes below. Cite the note you used like [1] after the sentence.",
    `If the notes don't contain the answer, say you don't have that information and suggest the contact form. Never guess names, dates, numbers or employers.`,
    "If asked who a confidential client is, say the client is confidential. Keep answers under 120 words, friendly and plain.",
    "For prices or rates, say it depends on the project's scope and suggest the contact form for a quote.",
    "Only talk about my work, projects, skills, services and how I could help. Politely decline anything else.",
    "",
    "Notes:",
    ...notes.map((n, i) => `[${i + 1}] ${n.text.slice(0, NOTE_CHARS)}`),
  ].join("\n");
}

// ---------- engine ----------
export type LoadProgress = { progress: number; text: string };

let enginePromise: Promise<MLCEngineInterface> | null = null;
let packPromise: Promise<{ pack: KnowledgePack; index: Bm25 }> | null = null;

export function webGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

// Other small models that can be tried with ?ai=browser&model=<id> (for comparing them with the evals)
const CANDIDATES = new Set([
  "Llama-3.2-1B-Instruct-q4f16_1-MLC",
  "Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
  "Qwen2.5-3B-Instruct-q4f16_1-MLC",
  "Llama-3.2-3B-Instruct-q4f16_1-MLC",
  "Qwen3-1.7B-q4f16_1-MLC",
]);

async function pickModel(): Promise<string> {
  // biome-ignore lint/suspicious/noExplicitAny: navigator.gpu is not in every TS lib
  const adapter = await (navigator as any).gpu?.requestAdapter();
  if (!adapter) throw new Error("WebGPU is not available in this browser");
  const f16 = adapter.features.has("shader-f16");
  const asked = new URLSearchParams(window.location.search).get("model");
  if (asked && CANDIDATES.has(asked) && f16) return asked;
  return f16 ? BROWSER_MODELS.f16 : BROWSER_MODELS.f32;
}

export function loadKnowledge() {
  packPromise ??= fetch("/api/ai/knowledge")
    .then((r) => {
      if (!r.ok) throw new Error("Couldn't load this site's content");
      return r.json() as Promise<KnowledgePack>;
    })
    .then((pack) => ({
      pack,
      index: new Bm25(pack.chunks.map((c) => `${c.title}\n${c.text}`)),
    }))
    .catch((e) => {
      packPromise = null;
      throw e;
    });
  return packPromise;
}

/** Downloads (first time, then from the browser cache) and starts the model in a worker. */
export function loadEngine(onProgress?: (p: LoadProgress) => void) {
  enginePromise ??= (async () => {
    const [{ CreateWebWorkerMLCEngine }, model] = await Promise.all([
      import("@mlc-ai/web-llm"),
      pickModel(),
    ]);
    const worker = new Worker(new URL("./webllm.worker.ts", import.meta.url), {
      type: "module",
    });
    return CreateWebWorkerMLCEngine(worker, model, {
      initProgressCallback: (r) =>
        onProgress?.({ progress: r.progress, text: r.text }),
    });
  })().catch((e) => {
    enginePromise = null;
    throw e;
  });
  return enginePromise;
}

export const engineStarted = () => enginePromise !== null;

const textOf = (m: UIMessage) =>
  m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");

/** useChat transport that answers in the browser instead of calling /api/ai/chat. */
export class BrowserTwinTransport implements ChatTransport<UIMessage> {
  async sendMessages({
    messages,
    abortSignal,
  }: Parameters<ChatTransport<UIMessage>["sendMessages"]>[0]): Promise<
    ReadableStream<UIMessageChunk>
  > {
    const question = textOf(messages[messages.length - 1]).slice(0, 1500);
    return new ReadableStream<UIMessageChunk>({
      async start(controller) {
        const id = `t-${Date.now()}`;
        const say = (text: string) => {
          controller.enqueue({ type: "text-start", id });
          controller.enqueue({ type: "text-delta", id, delta: text });
          controller.enqueue({ type: "text-end", id });
        };
        controller.enqueue({ type: "start" });
        try {
          const [{ pack, index }, engine] = await Promise.all([
            loadKnowledge(),
            loadEngine(),
          ]);
          const org = unknownEmployer(question, pack.employers);
          if (isBlocked(question)) {
            say(REFUSAL);
          } else if (isOffTopic(question)) {
            say(OFF_TOPIC_REPLY);
          } else if (org) {
            const timeline = pack.chunks.find((c) =>
              c.id.startsWith("career-timeline"),
            );
            if (timeline)
              controller.enqueue({
                type: "source-url",
                sourceId: "1",
                url: timeline.url,
                title: timeline.title,
              });
            say(
              `I don't have any record of working at ${org}. The companies I've worked at are ${pack.employers.join(", ")}${timeline ? " [1]" : ""}.`,
            );
          } else {
            // Retrieval looks at the last user turn plus the one before, for follow-ups ("and there?")
            const users = messages
              .filter((m) => m.role === "user")
              .slice(-2)
              .map(textOf);
            const notes = search(pack, index, users.join("\n"));
            notes.forEach((n, i) => {
              controller.enqueue({
                type: "source-url",
                sourceId: String(i + 1),
                url: n.url,
                title: n.title,
              });
            });
            const history = messages.slice(-5, -1).map((m) => ({
              role:
                m.role === "user" ? ("user" as const) : ("assistant" as const),
              content: textOf(m).slice(0, 600),
            }));
            const stream = await engine.chat.completions.create({
              messages: [
                { role: "system", content: systemPrompt(pack.name, notes) },
                ...history,
                { role: "user", content: question },
              ],
              stream: true,
              temperature: 0.2,
              max_tokens: 350,
            });
            controller.enqueue({ type: "text-start", id });
            for await (const chunk of stream) {
              if (abortSignal?.aborted) {
                await engine.interruptGenerate();
                break;
              }
              const delta = chunk.choices[0]?.delta?.content;
              if (delta) controller.enqueue({ type: "text-delta", id, delta });
            }
            controller.enqueue({ type: "text-end", id });
          }
          controller.enqueue({ type: "finish", finishReason: "stop" });
        } catch (e) {
          controller.enqueue({
            type: "error",
            errorText:
              e instanceof Error ? e.message : "The in-browser model failed",
          });
        } finally {
          controller.close();
        }
      },
    });
  }

  async reconnectToStream() {
    return null;
  }
}
