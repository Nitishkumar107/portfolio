"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import {
  ArrowUp,
  Bot,
  PanelRightClose,
  Phone,
  RotateCcw,
  Square,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSidebar } from "../ui/sidebar";
import { VoiceCallDialog } from "../voice/VoiceCallDialog";
import { ChatMarkdown } from "./ChatMarkdown";

type Status = "checking" | "online" | "busy" | "offline";

const SUGGESTIONS = [
  {
    label: "What do you do?",
    prompt: "Who are you and what kind of work do you do?",
  },
  {
    label: "On-prem GenAI",
    prompt: "Tell me about the on-prem GenAI platform you built.",
  },
  {
    label: "Your experience",
    prompt: "Summarise your professional experience.",
  },
  {
    label: "Hire you",
    prompt:
      "I need help building an AI solution for my company. How can you help?",
  },
];

const MAX_CHARS = 1500;

function useTwinStatus(): Status {
  const [status, setStatus] = useState<Status>("checking");
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const res = await fetch("/api/ai/health", { cache: "no-store" });
        const data = (await res.json()) as { status: string; busy?: boolean };
        if (!alive) return;
        setStatus(
          data.status === "online"
            ? data.busy
              ? "busy"
              : "online"
            : "offline",
        );
      } catch {
        if (alive) setStatus("offline");
      }
    };
    check();
    const timer = setInterval(check, 30_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return status;
}

function StatusPill({ status }: { status: Status }) {
  const styles: Record<Status, [string, string]> = {
    checking: ["bg-muted-foreground/50", "Checking…"],
    online: ["bg-emerald-500", "Online · local GPU"],
    busy: ["bg-amber-500", "Busy · queued"],
    offline: ["bg-rose-500", "Offline"],
  };
  const [dot, label] = styles[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-sidebar-border/60 px-2 py-0.5 text-[10px] text-muted-foreground">
      <span
        className={`size-1.5 rounded-full ${dot} ${status === "online" ? "animate-pulse" : ""}`}
      />
      {label}
    </span>
  );
}

function textOf(message: UIMessage) {
  return message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
}

function sourcesOf(message: UIMessage) {
  return message.parts.flatMap((p) =>
    p.type === "source-url"
      ? [{ id: p.sourceId, url: p.url, title: p.title }]
      : [],
  );
}

function friendlyError(error: Error): string {
  const msg = error.message.toLowerCase();
  if (msg.includes("offline"))
    return "My AI twin runs on my own GPU and is offline right now.";
  if (msg.includes("rate limited"))
    return "You've sent a lot of messages. Please wait a few minutes.";
  if (msg.includes("too long"))
    return `Please keep messages under ${MAX_CHARS} characters.`;
  return error.message.length < 160
    ? error.message
    : "Something went wrong. Please try again.";
}

export default function ChatPanel({
  firstName,
}: {
  firstName?: string | null;
}) {
  const { toggleSidebar } = useSidebar();
  const status = useTwinStatus();
  const [input, setInput] = useState("");
  const [calling, setCalling] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/ai/chat",
        // On a pitch page (/for/<slug>) the twin is primed with that company's context
        body: () => ({
          pitch: window.location.pathname.match(/^\/for\/([a-z0-9-]+)/)?.[1],
        }),
      }),
    [],
  );
  const {
    messages,
    sendMessage,
    status: chatStatus,
    stop,
    error,
    regenerate,
    clearError,
  } = useChat({
    transport,
  });

  const name = firstName || "me";
  const working = chatStatus === "submitted" || chatStatus === "streaming";
  const offline = status === "offline";

  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll whenever new content arrives
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, chatStatus]);

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || working || offline) return;
    if (error) clearError();
    sendMessage({ text: trimmed.slice(0, MAX_CHARS) });
    setInput("");
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      {/* header */}
      <div className="flex items-center gap-2 border-b border-sidebar-border/60 px-3 py-2">
        <div className="flex size-7 items-center justify-center rounded-md bg-violet-600 text-white">
          <Bot className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            Chat with {name}&apos;s AI twin
          </p>
          <StatusPill status={status} />
        </div>
        <button
          type="button"
          onClick={() => setCalling(true)}
          disabled={offline}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground disabled:opacity-40"
          aria-label="Start a voice call"
          title="Talk instead of typing"
        >
          <Phone className="size-4" />
        </button>
        <button
          type="button"
          onClick={toggleSidebar}
          className="rounded-md p-1.5 text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
          aria-label="Close chat"
        >
          <PanelRightClose className="size-4" />
        </button>
      </div>

      {/* messages */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-4"
        aria-live="polite"
      >
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Hi! I&apos;m {name}&apos;s AI twin. Ask me about projects,
              experience, skills, or how {name} could help with your AI project.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  disabled={offline}
                  onClick={() => send(s.prompt)}
                  className="rounded-lg border border-sidebar-border/70 px-2.5 py-2 text-left text-xs hover:border-violet-500/60 hover:bg-violet-500/5 disabled:opacity-50"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => {
          const text = textOf(m);
          if (m.role === "user") {
            return (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-violet-600 px-3 py-2 text-sm text-white">
                  {text}
                </p>
              </div>
            );
          }
          const retrieved = sourcesOf(m);
          const citations = Object.fromEntries(
            retrieved.map((s) => [s.id, { url: s.url, title: s.title }]),
          );
          // Chips for the pages the answer actually cites; all retrieved pages if it cites none.
          const cited = new Set(
            Array.from(text.matchAll(/\[(\d+)\]/g), (x) => x[1]),
          );
          const citedSources = retrieved.filter((s) => cited.has(s.id));
          const sources = citedSources.length ? citedSources : retrieved;
          return (
            <div key={m.id} className="space-y-2">
              {text ? <ChatMarkdown text={text} citations={citations} /> : null}
              {sources.length > 0 && text && (
                <div className="flex flex-wrap gap-1.5">
                  {sources.map((s) => (
                    <a
                      key={s.id}
                      href={s.url}
                      className="inline-flex max-w-full items-center gap-1 rounded-md border border-sidebar-border/70 px-1.5 py-0.5 text-[11px] text-muted-foreground hover:border-violet-500/60 hover:text-foreground"
                    >
                      <span className="font-semibold text-violet-600 dark:text-violet-300">
                        {s.id}
                      </span>
                      <span className="truncate">
                        {s.title?.replace(/^(Project|Blog post): /, "")}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {chatStatus === "submitted" && (
          <output className="flex gap-1 py-1" aria-label="Thinking">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="size-1.5 animate-bounce rounded-full bg-muted-foreground/60"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </output>
        )}

        {(error || offline) && (
          <div className="space-y-2 rounded-lg border border-rose-500/30 bg-rose-500/5 p-3 text-xs">
            <p>
              {error
                ? friendlyError(error)
                : "My AI twin runs on my own GPU and is offline right now."}
            </p>
            <div className="flex gap-2">
              {error && !offline && (
                <button
                  type="button"
                  onClick={() => regenerate()}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-1 hover:bg-background"
                >
                  <RotateCcw className="size-3" /> Retry
                </button>
              )}
              <a
                href="#contact"
                className="rounded-md bg-violet-600 px-2 py-1 text-white hover:bg-violet-700"
              >
                Leave a message
              </a>
            </div>
          </div>
        )}
      </div>

      {/* composer */}
      <form
        className="border-t border-sidebar-border/60 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <div className="flex items-end gap-2 rounded-xl border border-sidebar-border/70 bg-background px-2 py-1.5 focus-within:border-violet-500/60">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={1}
            maxLength={MAX_CHARS}
            disabled={offline}
            placeholder={
              offline ? "AI twin is offline" : `Ask ${name}'s AI twin…`
            }
            aria-label="Message"
            className="max-h-32 min-h-[1.75rem] flex-1 resize-none bg-transparent py-1 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />
          {working ? (
            <button
              type="button"
              onClick={() => stop()}
              className="rounded-lg bg-muted p-1.5 hover:bg-muted/70"
              aria-label="Stop"
            >
              <Square className="size-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim() || offline}
              className="rounded-lg bg-violet-600 p-1.5 text-white hover:bg-violet-700 disabled:opacity-40"
              aria-label="Send"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
        <p className="px-1 pt-1.5 text-[10px] leading-snug text-muted-foreground">
          Runs fully on {name}&apos;s own GPU: no third-party AI APIs. Answers
          come from this site&apos;s content and can be wrong.
        </p>
      </form>
      <VoiceCallDialog
        open={calling}
        onOpenChange={setCalling}
        firstName={firstName}
      />
    </div>
  );
}
