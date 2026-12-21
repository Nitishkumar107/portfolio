/**
 * AI twin chat: browser -> this route -> local AI gateway (Ollama on the owner's GPU).
 *
 * 1. Guard + retrieval in one gateway call (/v1/context).
 * 2. Unsafe input gets a fixed reply; the chat model is never called.
 * 3. Otherwise stream the answer from the gateway, with the retrieved pages sent
 *    first as source parts so the UI can show numbered citations.
 */
import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  type UIMessage,
  type UIMessageStreamWriter,
} from "ai";
import { after } from "next/server";
import { z } from "zod";
import {
  clientIpFrom,
  fetchContext,
  GatewayError,
  isGatewayConfigured,
  twinModel,
} from "@/lib/ai/gateway";
import { cachedMatch, getPitch, recordQuestion } from "@/lib/pitch";

export const maxDuration = 60;

const MAX_INPUT_CHARS = 1_500;
const HISTORY_MESSAGES = 8;

const bodySchema = z.object({
  messages: z
    .array(
      z.object({
        id: z.string(),
        role: z.enum(["user", "assistant"]),
        parts: z.array(z.looseObject({ type: z.string() })),
      }),
    )
    .min(1)
    .max(40),
  pitch: z
    .string()
    .regex(/^[a-z0-9-]{3,80}$/)
    .optional(),
});

function textOf(message: Pick<UIMessage, "parts">): string {
  return message.parts
    .map((p) => (p.type === "text" ? p.text : ""))
    .join("")
    .trim();
}

function writeText(writer: UIMessageStreamWriter, text: string) {
  writer.write({ type: "start" });
  writer.write({ type: "text-start", id: "fixed" });
  writer.write({ type: "text-delta", id: "fixed", delta: text });
  writer.write({ type: "text-end", id: "fixed" });
  writer.write({ type: "finish", finishReason: "stop" });
}

/** Shown to the visitor instead of raw errors (model and gateway details stay server-side). */
function friendlyError(error: unknown): string {
  const status = (error as { statusCode?: number } | null)?.statusCode;
  if (status === 503)
    return "My AI twin is busy right now. Please try again in a moment.";
  if (status === 429)
    return "You've sent a lot of messages. Please wait a few minutes.";
  console.error("[ai/chat]", error instanceof Error ? error.message : error);
  return "Something went wrong reaching my AI twin. Please try again.";
}

const json = (status: number, error: string) =>
  Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );

/** Extra context when the visitor arrived through a personalised pitch link. */
function pitchContext(
  pitch: NonNullable<Awaited<ReturnType<typeof getPitch>>>,
): string {
  const match = cachedMatch(pitch);
  const what =
    pitch.kind === "job"
      ? `considering me for the role "${pitch.role ?? "an AI role"}"`
      : "exploring an AI project with me";
  const reqs = match?.requirements
    .map((r) => `- ${r.requirement}: ${r.status}`)
    .join("\n");
  return `# Visitor context
The visitor came from a personal link for ${pitch.company}, ${what}. Where it is relevant, connect answers to what ${pitch.company} needs. Stay strictly factual: the notes remain the only source of facts, and be honest about gaps.${reqs ? `\nWhat they need and how I fit (from an earlier check):\n${reqs}` : ""}`;
}

export async function POST(request: Request) {
  if (!isGatewayConfigured()) return json(503, "offline");

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json(400, "invalid request");
  const messages = parsed.data.messages as UIMessage[];

  const userMessages = messages.filter((m) => m.role === "user");
  const question = textOf(userMessages.at(-1) ?? { parts: [] });
  if (!question) return json(400, "empty message");
  if (question.length > MAX_INPUT_CHARS) return json(413, "message too long");

  // Short follow-ups ("tell me more") retrieve better with the previous question attached.
  const before = userMessages.at(-2);
  const previous = before ? textOf(before) : "";
  const retrievalQuery =
    question.length < 60 && previous
      ? `${previous.slice(0, 300)}\n${question}`
      : question;

  const clientIp = clientIpFrom(request);
  const pitch = parsed.data.pitch ? await getPitch(parsed.data.pitch) : null;
  if (pitch) after(() => recordQuestion(pitch.slug, question).catch(() => {}));

  let context: Awaited<ReturnType<typeof fetchContext>>;
  try {
    context = await fetchContext(retrievalQuery, clientIp, request.signal);
  } catch (error) {
    if (error instanceof GatewayError && error.status === 429)
      return json(429, "rate limited");
    return json(503, "offline");
  }

  if (!context.safe) {
    return createUIMessageStreamResponse({
      stream: createUIMessageStream({
        execute: ({ writer }) =>
          writeText(
            writer,
            "I can't help with that one. I'm happy to talk about my projects, experience, skills or how I could help with your AI project.",
          ),
      }),
    });
  }

  const modelMessages = await convertToModelMessages(
    messages.slice(-HISTORY_MESSAGES),
  );
  const origin = new URL(request.url).origin;

  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      writer.write({ type: "start" });
      for (const doc of context.docs) {
        if (!doc.url) continue; // twin-only content: usable in answers, no public page to link
        writer.write({
          type: "source-url",
          sourceId: String(doc.n),
          url: new URL(doc.url, origin).toString(),
          title: doc.title,
        });
      }

      const result = streamText({
        model: twinModel(clientIp),
        // Persona + numbered notes are built by the gateway (shared with voice)
        instructions: pitch
          ? `${context.system}\n\n${pitchContext(pitch)}`
          : context.system,
        messages: modelMessages,
        temperature: 0.3,
        maxOutputTokens: 600,
        abortSignal: request.signal,
      });
      writer.merge(
        result.toUIMessageStream({ sendStart: false, onError: friendlyError }),
      );
    },
    onError: friendlyError,
  });

  return createUIMessageStreamResponse({ stream });
}
