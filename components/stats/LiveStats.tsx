"use client";

import {
  Activity,
  Cpu,
  Gauge,
  MessageSquare,
  Mic,
  Moon,
  Timer,
} from "lucide-react";
import { useEffect, useState } from "react";

type Stats = {
  online: boolean;
  uptime_s?: number;
  first_token_ms_p50?: number | null;
  queue_wait_ms_p50?: number | null;
  queue_wait_ms_max?: number | null;
  tokens_per_s_p50?: number | null;
  voice_reply_ms_p50?: number | null;
  today?: Record<string, number>;
  gpu?: {
    name: string;
    vram_used_gb: number;
    vram_total_gb: number;
    utilization_pct: number;
    temperature_c: number;
  } | null;
  loaded_models?: { name: string; vram_gb: number }[];
  swap?: {
    mode: "standard" | "vision";
    swapping: string | null;
    hold_s: number;
    swaps: number;
    last_swap: { to: string; seconds: number; at: number } | null;
    standard: string;
    vision: string;
  };
  queue?: { active: number; waiting: number; max: number };
  voice?: { status: string; sessions: number; max: number };
  index?: { chunks: number; updated_at?: string | null };
  idle?: {
    idle_for_s: number;
    idle_after_s: number;
    running: string | null;
    jobs: {
      name: string;
      title: string;
      every_h: number;
      last_ok: number | null;
      last_status: "ok" | "preempted" | "error" | null;
      summary: Record<string, unknown> | null;
    }[];
  };
};

const ago = (t: number) => {
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 90) return "just now";
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 129600) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
};

function jobSummary(name: string, s: Record<string, unknown>): string {
  if (name === "evals") {
    const failed = (s.failed as string[] | undefined) ?? [];
    return `${s.passed}/${s.total} answers passed${failed.length ? ` (failing: ${failed.join(", ")})` : ""}${s.first_token_median_s ? ` · first token ${s.first_token_median_s} s` : ""}`;
  }
  if (name === "reindex")
    return `${s.chunks} chunks · ${s.changed ? "picked up new content" : "already up to date"}`;
  if (name === "warm_lab")
    return `${s.sql_answers} NL2SQL sample answers and ${s.test_heals} test heals ready`;
  return "done";
}

function IdleJobs({ idle }: { idle: NonNullable<Stats["idle"]> }) {
  const quietMin = Math.floor(idle.idle_for_s / 60);
  const status = idle.running
    ? `Running now: ${idle.jobs.find((j) => j.name === idle.running)?.title ?? idle.running}`
    : idle.idle_for_s >= idle.idle_after_s
      ? `Quiet for ${quietMin} min: jobs may run`
      : `Last visitor ${quietMin < 1 ? "under a minute" : `${quietMin} min`} ago: jobs wait for ${Math.round(idle.idle_after_s / 60)} quiet minutes`;
  return (
    <div className="rounded-2xl border p-4">
      <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
        <Moon className="h-3.5 w-3.5" /> Background jobs
      </p>
      <p className="mt-2 text-sm">{status}</p>
      <ul className="mt-3 space-y-1.5 text-sm">
        {idle.jobs.map((j) => (
          <li key={j.name} className="flex flex-wrap gap-x-2">
            <span className="font-medium">{j.title}</span>
            <span className="text-muted-foreground">
              {j.last_ok && j.summary
                ? `${jobSummary(j.name, j.summary)} · ${ago(j.last_ok)}`
                : "not run yet"}
              {` · every ${j.every_h} h`}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">
        They use the GPU at the lowest priority and pause the moment a visitor
        arrives.
      </p>
    </div>
  );
}

const uptime = (s: number) => {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
};

function Tile({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Activity;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border p-4">
      <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
        <Icon className="h-3.5 w-3.5" /> {label}
      </p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Polls /api/ai/stats every 10 s. Every number comes from the running gateway. */
export function LiveStats() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let stop = false;
    const load = () =>
      fetch("/api/ai/stats", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: Stats) => !stop && setStats(d))
        .catch(() => !stop && setStats({ online: false }));
    load();
    const t = setInterval(load, 10_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  if (!stats)
    return (
      <div className="h-40 animate-pulse rounded-3xl border bg-muted/30" />
    );
  if (!stats.online)
    return (
      <p className="rounded-3xl border p-6 text-muted-foreground">
        The GPU box is offline right now, so there are no live numbers. The site
        still works; AI features come back when it does.
      </p>
    );

  const t = stats.today ?? {};
  const ms = (v?: number | null) =>
    v == null
      ? "–"
      : v >= 1000
        ? `${(v / 1000).toFixed(2)} s`
        : `${Math.round(v)} ms`;
  const gpu = stats.gpu;
  const vramPct = gpu
    ? Math.round((gpu.vram_used_gb / gpu.vram_total_gb) * 100)
    : 0;

  return (
    <div className="space-y-4">
      <p className="inline-flex items-center gap-2 text-sm text-emerald-600 dark:text-emerald-400">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
        </span>
        Live from the gateway · refreshes every 10 s
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Tile
          icon={Timer}
          label="Chat first token (p50)"
          value={ms(stats.first_token_ms_p50)}
          hint={`once a chat reaches the GPU · queue wait p50 ${ms(stats.queue_wait_ms_p50)}, worst ${ms(stats.queue_wait_ms_max)}`}
        />
        <Tile
          icon={Gauge}
          label="Generation speed (p50)"
          value={
            stats.tokens_per_s_p50
              ? `${Math.round(stats.tokens_per_s_p50)} tok/s`
              : "–"
          }
        />
        <Tile
          icon={Mic}
          label="Voice reply (p50)"
          value={ms(stats.voice_reply_ms_p50)}
          hint="end of your speech to first audio"
        />
        <Tile
          icon={MessageSquare}
          label="Today"
          value={`${t.chat_turns ?? 0} chats`}
          hint={`${t.voice_calls ?? 0} voice calls · ${t.architect_briefs ?? 0} solution designs · ${t.fit_checks ?? 0} fit checks · ${t.sql_questions ?? 0} Lab queries · ${t.agent_runs ?? 0} agent runs · ${t.test_runs ?? 0} test runs`}
        />
        <Tile
          icon={Activity}
          label="Right now"
          value={`${stats.queue?.active ?? 0}/${stats.queue?.max ?? 0} busy`}
          hint={`${stats.queue?.waiting ?? 0} waiting · ${stats.voice?.sessions ?? 0}/${stats.voice?.max ?? 0} voice lines`}
        />
        <Tile
          icon={Timer}
          label="Uptime"
          value={stats.uptime_s ? uptime(stats.uptime_s) : "–"}
          hint={`${stats.index?.chunks ?? 0} knowledge chunks indexed`}
        />
      </div>
      {gpu && (
        <div className="rounded-2xl border p-4">
          <p className="flex items-center gap-2 text-xs uppercase tracking-wide text-muted-foreground">
            <Cpu className="h-3.5 w-3.5" /> {gpu.name}
          </p>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${vramPct}%` }}
            />
          </div>
          <p className="mt-2 text-sm tabular-nums">
            {gpu.vram_used_gb} / {gpu.vram_total_gb} GB VRAM ·{" "}
            {gpu.utilization_pct}% busy · {gpu.temperature_c}°C
          </p>
          {stats.loaded_models?.length ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Loaded in Ollama:{" "}
              {stats.loaded_models
                .map((m) => `${m.name} (${m.vram_gb} GB)`)
                .join(" · ")}
              . Speech recognition runs in its own process; text-to-speech and
              voice detection run on the CPU.
            </p>
          ) : null}
          {stats.swap && (
            <p className="mt-1 text-xs text-muted-foreground">
              {stats.swap.swapping
                ? `Swapping models right now (to ${stats.swap.swapping} mode).`
                : stats.swap.mode === "vision"
                  ? `Vision mode: the invoice reader loaded ${stats.swap.vision}, which also answers chat until vision is unused for ${Math.round(stats.swap.hold_s / 60)} min.`
                  : `Chat runs on ${stats.swap.standard}. The invoice reader swaps in ${stats.swap.vision} on demand.`}
              {stats.swap.last_swap
                ? ` Last swap took ${stats.swap.last_swap.seconds} s, ${ago(stats.swap.last_swap.at)}.`
                : ""}
            </p>
          )}
        </div>
      )}
      {stats.idle && <IdleJobs idle={stats.idle} />}
    </div>
  );
}
