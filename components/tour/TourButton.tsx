"use client";

import {
  Briefcase,
  Compass,
  Loader2,
  MessageCircle,
  Pause,
  Play,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { OPEN_AI_TWIN_EVENT } from "@/components/SidebarToggle";

type Persona = "recruiter" | "client";
type Step = { section: string; text: string; duration: number; audio: string };

const LABELS: Record<string, string> = {
  home: "Welcome",
  about: "About",
  experience: "Experience",
  skills: "Skills",
  projects: "Projects",
  services: "Services",
  contact: "Get in touch",
};

/**
 * "60-second tour": the AI twin narrates the homepage, scrolling to and highlighting each
 * section. Narration is pre-rendered on the owner's GPU box and cached; sections that are
 * switched off in the CMS are skipped.
 */
export function TourButton() {
  const [available, setAvailable] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const highlighted = useRef<HTMLElement | null>(null);

  useEffect(() => {
    fetch("/api/ai/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { voice?: string }) =>
        setAvailable(d.voice === "ready" || d.voice === "busy"),
      )
      .catch(() => setAvailable(false));
  }, []);

  const clearHighlight = useCallback(() => {
    highlighted.current?.classList.remove("tour-highlight");
    highlighted.current = null;
  }, []);

  const stop = useCallback(() => {
    audioRef.current?.pause();
    audioRef.current = null;
    clearHighlight();
    setSteps(null);
    setIndex(0);
    setPaused(false);
  }, [clearHighlight]);

  // Play the current step: scroll, highlight, narrate, then advance.
  useEffect(() => {
    if (!steps) return;
    if (index >= steps.length) {
      stop();
      return;
    }
    const step = steps[index];
    const el = document.getElementById(step.section);
    if (!el) {
      setIndex((i) => i + 1); // section disabled in the CMS
      return;
    }
    clearHighlight();
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    el.classList.add("tour-highlight");
    highlighted.current = el;

    const audio = new Audio(step.audio);
    audioRef.current = audio;
    let next: ReturnType<typeof setTimeout> | undefined;
    audio.onended = () => {
      next = setTimeout(() => setIndex((i) => i + 1), 500);
    };
    audio.onerror = () => {
      // no audio: keep the captions moving at reading speed
      next = setTimeout(
        () => setIndex((i) => i + 1),
        Math.max(3000, step.duration * 1000),
      );
    };
    setPaused(false);
    audio.play().catch(() => audio.onerror?.(new Event("error")));
    return () => {
      clearTimeout(next);
      audio.pause();
    };
  }, [steps, index, stop, clearHighlight]);

  useEffect(() => {
    if (!steps) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && stop();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps, stop]);

  async function start(persona: Persona) {
    setChoosing(false);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/ai/tour?persona=${persona}`);
      const data = await res.json();
      if (!res.ok || !data.steps?.length) throw new Error();
      setIndex(0);
      setSteps(data.steps);
    } catch {
      setError("The tour isn't available right now.");
      setTimeout(() => setError(null), 4000);
    } finally {
      setLoading(false);
    }
  }

  function togglePause() {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play().catch(() => {});
      setPaused(false);
    } else {
      audio.pause();
      setPaused(true);
    }
  }

  if (!available) return null;
  const step = steps?.[index];

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => setChoosing((v) => !v)}
          disabled={loading || Boolean(steps)}
          className="inline-flex items-center gap-2 rounded-full border px-6 py-4 font-semibold transition-colors hover:bg-accent disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Compass className="h-5 w-5" />
          )}
          {loading ? "Preparing tour…" : "60-second tour"}
        </button>
        {choosing && (
          <div className="absolute top-full left-0 z-40 mt-2 w-64 space-y-1 rounded-2xl border bg-popover p-2 shadow-xl">
            <p className="px-2 py-1 text-xs text-muted-foreground">
              Which tour?
            </p>
            <button
              type="button"
              onClick={() => start("recruiter")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-accent"
            >
              <Briefcase className="h-4 w-4 text-primary" /> I&apos;m hiring
            </button>
            <button
              type="button"
              onClick={() => start("client")}
              className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-accent"
            >
              <Sparkles className="h-4 w-4 text-primary" /> I need an AI
              solution
            </button>
          </div>
        )}
        {error && (
          <p className="absolute top-full left-0 mt-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {steps && step && (
        <section
          aria-label="Guided tour"
          className="fixed inset-x-0 bottom-4 z-50 mx-auto w-[min(640px,calc(100vw-2rem))] rounded-2xl border bg-background/95 p-4 shadow-2xl backdrop-blur"
        >
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-widest text-primary">
              {LABELS[step.section] ?? step.section} · {index + 1}/
              {steps.length}
            </p>
            <button
              type="button"
              onClick={stop}
              aria-label="End tour"
              className="rounded-lg p-1 hover:bg-accent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2 text-sm leading-relaxed" aria-live="polite">
            {step.text}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm hover:border-primary"
            >
              {paused ? (
                <Play className="h-4 w-4" />
              ) : (
                <Pause className="h-4 w-4" />
              )}{" "}
              {paused ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              onClick={() => setIndex((i) => i + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm hover:border-primary"
            >
              <SkipForward className="h-4 w-4" /> Next
            </button>
            <button
              type="button"
              onClick={() => {
                audioRef.current?.pause();
                setPaused(true);
                window.dispatchEvent(new Event(OPEN_AI_TWIN_EVENT));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
            >
              <MessageCircle className="h-4 w-4" /> Ask a question
            </button>
          </div>
        </section>
      )}
    </>
  );
}
