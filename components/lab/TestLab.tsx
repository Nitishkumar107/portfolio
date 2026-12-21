"use client";

import {
  ArrowRight,
  Bug,
  CircleCheck,
  CircleDashed,
  CircleX,
  Eye,
  FileCode2,
  Loader2,
  Play,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import type { TestEvent, TestInfo, TestStep } from "@/lib/ai/gateway";

type Done = Extract<TestEvent, { type: "done" }>;

const STATUS = {
  passed: {
    label: "Passed",
    icon: CircleCheck,
    cls: "text-emerald-700 dark:text-emerald-300",
  },
  healed: {
    label: "Healed",
    icon: Wrench,
    cls: "text-sky-700 dark:text-sky-300",
  },
  bug: { label: "Bug", icon: Bug, cls: "text-red-700 dark:text-red-300" },
  broken: {
    label: "Broken",
    icon: CircleX,
    cls: "text-red-700 dark:text-red-300",
  },
  skipped: {
    label: "Skipped",
    icon: CircleDashed,
    cls: "text-muted-foreground",
  },
  pending: {
    label: "Waiting",
    icon: CircleDashed,
    cls: "text-muted-foreground",
  },
} as const;

const VERDICT = {
  passed: "border-emerald-500/40 bg-emerald-500/10",
  healed: "border-sky-500/40 bg-sky-500/10",
  bug: "border-red-500/40 bg-red-500/10",
  broken: "border-red-500/40 bg-red-500/10",
} as const;

const describeStep = (s: TestStep) =>
  s.action === "goto" ? "Open the shop" : (s.intent ?? s.action);

export function TestLab({ info }: { info: TestInfo }) {
  const [version, setVersion] = useState("v2");
  const [heal, setHeal] = useState(true);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<TestStep[]>([]);
  const [total, setTotal] = useState(0);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);

  async function run() {
    if (running) return;
    setRunning(true);
    setSteps([]);
    setDone(null);
    setError(null);
    setTotal(0);
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const res = await fetch("/api/lab/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version, heal }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "Something went wrong");
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done: end } = await reader.read();
        if (end) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as TestEvent;
          if (event.type === "start") setTotal(event.total);
          else if (event.type === "step") {
            const { type: _t, ...step } = event;
            setSteps((s) => [...s, step]);
          } else if (event.type === "done") setDone(event);
          else if (event.type === "error")
            throw new Error(
              event.error === "busy"
                ? "My GPU is busy with other visitors. Please try again in a minute."
                : "The test run failed. Please try again.",
            );
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setRunning(false);
    }
  }

  const selected = info.versions.find((v) => v.id === version);
  const waitingFor = running && steps.length < total ? steps.length + 1 : null;

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <p className="text-sm font-medium">1. Pick a release to test</p>
        <div className="grid gap-3 md:grid-cols-3">
          {info.versions.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVersion(v.id)}
              disabled={running}
              aria-pressed={version === v.id}
              className={`rounded-xl border p-4 text-left transition disabled:opacity-60 ${version === v.id ? "border-primary ring-2 ring-primary/20" : "hover:border-primary/60"}`}
            >
              <span className="block font-medium">{v.label}</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                {v.about}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={heal}
              onChange={(e) => setHeal(e.target.checked)}
              disabled={running}
              className="h-4 w-4 accent-primary"
            />
            Self-healing on
          </label>
          <button
            type="button"
            onClick={run}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60"
          >
            {running ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Run the checkout test on {selected?.label}
          </button>
          <button
            type="button"
            onClick={() => setPreview((p) => !p)}
            className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
          >
            <Eye className="h-4 w-4" />
            {preview ? "Hide" : "Preview"} {selected?.label}
          </button>
        </div>
        {preview && (
          <iframe
            key={version}
            title={`${selected?.label} of the sample shop`}
            srcDoc={info.apps[version]}
            sandbox="allow-scripts"
            className="h-96 w-full rounded-xl border bg-white"
          />
        )}
      </section>

      <div ref={resultsRef} className="scroll-mt-24 space-y-6">
        {(running || steps.length > 0) && (
          <section className="space-y-2">
            <p className="text-sm font-medium">
              2. Steps{" "}
              <span className="font-normal text-muted-foreground">
                ({steps.length}/{total || "…"}, streamed live from headless
                Chrome)
              </span>
            </p>
            <ol className="space-y-2" aria-live="polite">
              {steps.map((s) => (
                <StepRow key={s.n} step={s} />
              ))}
              {waitingFor && (
                <li className="flex items-center gap-2 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Step {waitingFor}: running
                  {heal ? " (healing calls the model if a selector broke)" : ""}
                  …
                </li>
              )}
            </ol>
          </section>
        )}
        {error && (
          <p className="rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {done && <Summary done={done} />}
      </div>

      <section className="space-y-3 rounded-2xl border p-4 md:p-6">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <FileCode2 className="h-4 w-4 text-muted-foreground" /> The test,
          written for Release 1.0
        </h2>
        <pre className="max-h-96 overflow-auto rounded-xl bg-muted/50 p-4 text-xs leading-relaxed">
          {info.suite}
        </pre>
        <Link
          href="/architect"
          className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm transition hover:border-primary"
        >
          <span>
            <span className="block font-medium">
              Spending more time fixing tests than writing them?
            </span>
            <span className="text-xs text-muted-foreground">
              Design an AI testing setup with my AI architect
            </span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
        </Link>
      </section>
    </div>
  );
}

function StepRow({ step: s }: { step: TestStep }) {
  const st = STATUS[s.status];
  const Icon = st.icon;
  return (
    <li className="rounded-xl border p-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-5 text-right tabular-nums text-muted-foreground">
          {s.n}
        </span>
        <span
          className={`inline-flex w-20 items-center gap-1 text-xs font-medium ${st.cls}`}
        >
          <Icon className="h-4 w-4" /> {st.label}
        </span>
        <span className="font-mono text-xs text-muted-foreground">
          {s.action}
        </span>
        <span className="order-last min-w-0 basis-full pl-8 sm:order-none sm:basis-0 sm:flex-1 sm:pl-0">
          {describeStep(s)}
        </span>
        {s.status !== "skipped" && (
          <span className="ml-auto text-xs tabular-nums text-muted-foreground sm:ml-0">
            {s.ms} ms
          </span>
        )}
      </div>
      {s.selector && (
        <p className="mt-1 pl-8 font-mono text-xs">
          <span
            className={
              s.healed
                ? "text-muted-foreground line-through"
                : "text-muted-foreground"
            }
          >
            {s.selector}
          </span>
          {s.healed && (
            <span className="text-sky-700 dark:text-sky-300">
              {" "}
              → {s.healed.selector}
            </span>
          )}
        </p>
      )}
      {s.status === "bug" && (
        <p className="mt-2 pl-8 text-xs">
          Expected <b>{s.expected}</b>, the page shows <b>{s.actual}</b>. Not
          healed: assertions are never changed automatically.
        </p>
      )}
      {s.status === "broken" && (
        <p className="mt-2 pl-8 text-xs text-red-700 dark:text-red-300">
          {s.detail}
        </p>
      )}
      {s.healed && (
        <details className="mt-2 pl-8 text-xs">
          <summary className="cursor-pointer text-muted-foreground">
            Why this element ({s.healed.confidence} confidence
            {s.healed.cached
              ? ", remembered from an earlier run"
              : `, model ${(s.healed.llm_ms / 1000).toFixed(1)} s`}
            )
          </summary>
          <div className="mt-2 grid gap-3 md:grid-cols-[1fr_280px]">
            <div className="space-y-2">
              <p>
                Old selector failed: {s.healed.why_broken}. {s.healed.reason}
              </p>
              <p className="font-mono text-muted-foreground">
                {s.healed.element}
              </p>
              <ul className="space-y-1">
                {s.healed.checks.map((c) => (
                  <li key={c} className="flex gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    {c}
                  </li>
                ))}
              </ul>
            </div>
            {s.shot && (
              // biome-ignore lint/performance/noImgElement: data-URL screenshot from the run
              <img
                src={s.shot}
                alt={`Step ${s.n}: the healed element outlined in red`}
                className="w-full rounded-lg border"
              />
            )}
          </div>
        </details>
      )}
    </li>
  );
}

function Summary({ done }: { done: Done }) {
  const healedFresh = done.steps.filter(
    (s) => s.healed && !s.healed.cached,
  ).length;
  const remembered = done.steps.filter((s) => s.healed?.cached).length;
  const bugStep = done.steps.find((s) => s.status === "bug");
  return (
    <section className="space-y-4">
      <div className={`rounded-2xl border p-4 ${VERDICT[done.verdict.status]}`}>
        <p className="font-semibold">{done.verdict.headline}</p>
        <p className="mt-1 text-sm">{done.verdict.detail}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          {(done.ms / 1000).toFixed(1)} s · {done.llm_calls} model call
          {done.llm_calls === 1 ? "" : "s"}
          {remembered ? ` · ${remembered} heal(s) remembered` : ""}
          {healedFresh ? ` · ${healedFresh} new heal(s)` : ""} ·{" "}
          {done.blocked_requests.length} outside request(s) blocked
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {done.patch && (
          <div className="min-w-0 space-y-2">
            <p className="text-sm font-medium">
              Patch for the test file{" "}
              <span className="font-normal text-muted-foreground">
                (selectors only, for review)
              </span>
            </p>
            <pre className="max-h-96 overflow-auto rounded-xl border bg-muted/30 p-3 text-xs leading-relaxed">
              {done.patch.split("\n").map((line, i) => (
                <span
                  key={`${i}-${line}`}
                  className={`block ${line.startsWith("+") && !line.startsWith("+++") ? "bg-emerald-500/15" : line.startsWith("-") && !line.startsWith("---") ? "bg-red-500/15" : ""}`}
                >
                  {line || " "}
                </span>
              ))}
            </pre>
          </div>
        )}
        {(bugStep?.shot ?? done.final_shot) && (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {bugStep
                ? `Screen at the bug (step ${bugStep.n})`
                : "Last screen"}
            </p>
            {/* biome-ignore lint/performance/noImgElement: data-URL screenshot from the run */}
            <img
              src={bugStep?.shot ?? done.final_shot ?? ""}
              alt={
                bugStep
                  ? "The cart showing the wrong total"
                  : "The final screen of the test run"
              }
              className="w-full rounded-xl border"
            />
          </div>
        )}
      </div>
    </section>
  );
}
