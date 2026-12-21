"use client";

import { Mic, MicOff, Phone, PhoneOff, ShieldCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { type CallStatus, useVoiceCall } from "./useVoiceCall";

const LABELS: Record<CallStatus, string> = {
  idle: "Ready when you are",
  connecting: "Connecting…",
  listening: "Listening…",
  hearing: "Hearing you…",
  thinking: "Thinking…",
  speaking: "Speaking · tap to interrupt",
  ended: "Call ended",
  error: "Can't connect",
};

const LIVE: CallStatus[] = ["listening", "hearing", "thinking", "speaking"];

function Orb({
  status,
  readLevel,
  onTap,
}: {
  status: CallStatus;
  readLevel: () => number;
  onTap: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const live = LIVE.includes(status);

  // Scale the orb with the current voice level, without re-rendering React every frame.
  useEffect(() => {
    if (!live) return;
    let frame = 0;
    let smooth = 0;
    const tick = () => {
      smooth = smooth * 0.75 + readLevel() * 0.25;
      ref.current?.style.setProperty("--level", smooth.toFixed(3));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live, readLevel]);

  const tint =
    status === "speaking"
      ? "from-violet-500 to-fuchsia-500"
      : status === "thinking"
        ? "from-amber-400 to-violet-500"
        : status === "hearing"
          ? "from-emerald-400 to-sky-500"
          : "from-sky-500 to-violet-500";

  return (
    <button
      ref={ref}
      type="button"
      onClick={onTap}
      disabled={status !== "speaking"}
      aria-label={status === "speaking" ? "Interrupt" : LABELS[status]}
      className="relative mx-auto flex size-40 items-center justify-center disabled:cursor-default"
      style={{ "--level": 0 } as React.CSSProperties}
    >
      <span
        className={`absolute inset-0 rounded-full bg-gradient-to-br ${tint} opacity-25 blur-2xl transition-transform duration-75`}
        style={{ transform: "scale(calc(1 + var(--level) * 0.6))" }}
      />
      <span
        className={`relative size-28 rounded-full bg-gradient-to-br ${tint} shadow-[0_0_60px_rgba(139,92,246,0.45)] transition-transform duration-75 ${status === "thinking" ? "animate-pulse" : ""}`}
        style={{ transform: "scale(calc(1 + var(--level) * 0.25))" }}
      />
    </button>
  );
}

export function VoiceCallDialog({
  open,
  onOpenChange,
  firstName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  firstName?: string | null;
}) {
  const call = useVoiceCall();
  const name = firstName || "me";
  const live = LIVE.includes(call.status) || call.status === "connecting";
  const last = call.turns.at(-1);
  const latency = [...call.turns]
    .reverse()
    .find((t) => t.firstAudioMs)?.firstAudioMs;

  const close = (next: boolean) => {
    if (!next) call.end();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle className="text-center">
          Call {name}&apos;s AI twin
        </DialogTitle>
        <DialogDescription className="flex items-center justify-center gap-1.5 text-center text-xs">
          <ShieldCheck className="size-3.5" />
          Runs on {name}&apos;s own GPU. Your audio is never stored.
        </DialogDescription>

        <div className="py-2">
          <Orb
            status={call.status}
            readLevel={call.readLevel}
            onTap={call.interrupt}
          />
          <p
            className="mt-2 text-center text-sm font-medium text-muted-foreground"
            aria-live="polite"
          >
            {LABELS[call.status]}
          </p>
        </div>

        {/* captions */}
        <div
          className="min-h-24 space-y-2 rounded-lg bg-muted/40 p-3 text-sm"
          aria-live="polite"
        >
          {call.status === "idle" && (
            <p className="text-muted-foreground">
              Ask about projects, experience or how {name} can help with your AI
              project, in English or Hindi. Headphones work best.
            </p>
          )}
          {last?.user && <p className="text-muted-foreground">“{last.user}”</p>}
          {last?.assistant && <p>{last.assistant}</p>}
          {call.error && (
            <p className="text-rose-600 dark:text-rose-400">{call.error}</p>
          )}
          {call.status === "ended" && !call.error && (
            <p className="text-muted-foreground">
              Thanks for calling! Want to talk to {name} directly?
            </p>
          )}
        </div>

        {last && last.sources.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {last.sources.slice(0, 4).map((s) => (
              <a
                key={s.n}
                href={s.url}
                onClick={() => close(false)}
                className="max-w-full truncate rounded-md border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:border-violet-500/60 hover:text-foreground"
              >
                {s.title.replace(/^(Project|Blog post): /, "")}
              </a>
            ))}
          </div>
        )}

        <div className="flex items-center justify-center gap-3 pt-1">
          {live ? (
            <>
              <button
                type="button"
                onClick={call.toggleMute}
                aria-pressed={call.muted}
                className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-muted"
              >
                {call.muted ? (
                  <MicOff className="size-4" />
                ) : (
                  <Mic className="size-4" />
                )}
                {call.muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                onClick={() => close(false)}
                className="inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-sm text-white hover:bg-rose-700"
              >
                <PhoneOff className="size-4" /> End call
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={call.start}
                className="inline-flex items-center gap-2 rounded-full bg-violet-600 px-5 py-2 text-sm font-medium text-white hover:bg-violet-700"
              >
                <Phone className="size-4" />{" "}
                {call.status === "idle" ? "Start call" : "Call again"}
              </button>
              {(call.status === "ended" || call.status === "error") && (
                <button
                  type="button"
                  onClick={() => {
                    close(false);
                    document
                      .getElementById("contact")
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
                  className="rounded-full border px-4 py-2 text-sm hover:bg-muted"
                >
                  Leave a message
                </button>
              )}
            </>
          )}
        </div>

        {latency && (
          <p className="text-center text-[10px] text-muted-foreground">
            Last answer started {(latency / 1000).toFixed(1)} s after you
            stopped talking · Whisper + Qwen3 + Kokoro, all local
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
