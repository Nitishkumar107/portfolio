"use client";

import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Database,
  Loader2,
  ShieldCheck,
  Sparkles,
  Table2,
  Wrench,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { SqlAnswer, SqlSchema } from "@/lib/ai/gateway";
import { formatValue, SqlChart } from "./SqlChart";

type Ok = Extract<SqlAnswer, { sql: string }>;

const PROGRESS = [
  "Safety check on your question…",
  "Writing SQL from the schema…",
  "Validating the query: read-only, allowed tables, row limit…",
  "Running it on the read-only sample database…",
  "Summarising the result from computed facts…",
];

const ROWS_SHOWN = 50;

export function SqlLab({ schema }: { schema: SqlSchema | null }) {
  const [question, setQuestion] = useState("");
  const [asked, setAsked] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<SqlAnswer | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading) return;
    setStep(0);
    const t = setInterval(
      () => setStep((s) => Math.min(s + 1, PROGRESS.length - 1)),
      1400,
    );
    return () => clearInterval(t);
  }, [loading]);

  async function ask(q: string) {
    const text = q.trim();
    if (text.length < 5 || loading) return;
    setQuestion(text);
    setAsked(text);
    setLoading(true);
    setError(null);
    setAnswer(null);
    try {
      const res = await fetch("/api/lab/sql", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setAnswer(data);
      requestAnimationFrame(() =>
        resultRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
      <div className="min-w-0 space-y-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(question);
          }}
          className="space-y-3"
        >
          <label htmlFor="sql-question" className="text-sm font-medium">
            Ask a business question in plain English
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="sql-question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={300}
              placeholder="e.g. Which region grew fastest in 2026?"
              className="w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="submit"
              disabled={loading || question.trim().length < 5}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Ask
            </button>
          </div>
          {schema?.samples?.length ? (
            <div className="flex flex-wrap gap-2 pt-1">
              {schema.samples.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={loading}
                  onClick={() => ask(s)}
                  className="rounded-full border px-3 py-1.5 text-xs text-muted-foreground transition hover:border-primary hover:text-foreground disabled:opacity-50"
                >
                  {s}
                </button>
              ))}
            </div>
          ) : null}
        </form>

        <div ref={resultRef} className="scroll-mt-24" aria-live="polite">
          {loading && (
            <div className="flex items-center gap-3 rounded-2xl border bg-muted/30 p-5 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              {PROGRESS[step]}
            </div>
          )}
          {error && (
            <p className="rounded-2xl border border-destructive/40 bg-destructive/5 p-5 text-sm text-destructive">
              {error}
            </p>
          )}
          {answer?.safe && !answer.answerable && (
            <div className="rounded-2xl border bg-muted/30 p-5 text-sm">
              <p className="font-medium">Not something I can query</p>
              <p className="mt-1 text-muted-foreground">{answer.reason}</p>
            </div>
          )}
          {answer?.safe && answer.answerable && answer.failed && (
            <div className="rounded-2xl border bg-muted/30 p-5 text-sm">
              <p className="font-medium">
                I couldn&apos;t write a query that passed the checks.
              </p>
              <p className="mt-1 text-muted-foreground">
                Every attempt was rejected before it touched the data. Try
                rephrasing, or pick one of the sample questions.
              </p>
            </div>
          )}
          {answer?.safe && answer.answerable && !answer.failed && (
            <Answer answer={answer} question={asked} />
          )}
        </div>
      </div>

      <SchemaPanel schema={schema} />
    </div>
  );
}

function Answer({ answer, question }: { answer: Ok; question: string }) {
  const { result } = answer;
  const empty = result.rows.length === 0;
  const single = result.rows.length === 1 && result.columns.length <= 4;
  return (
    <article className="space-y-6 rounded-2xl border p-5 md:p-6">
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
          {question}
        </p>
        {answer.insight ? (
          <p className="text-lg font-medium leading-snug">{answer.insight}</p>
        ) : (
          <p className="text-muted-foreground">{answer.explanation}</p>
        )}
        <p className="text-xs text-muted-foreground">
          {result.rows.length}
          {result.truncated ? "+" : ""} row
          {result.rows.length === 1 ? "" : "s"} · query {result.ms} ms · total{" "}
          {(answer.total_ms / 1000).toFixed(1)} s on my GPU
          {answer.precomputed_at
            ? ", precomputed while the site was quiet"
            : ""}
        </p>
      </header>

      {empty ? (
        <p className="text-sm text-muted-foreground">
          The query ran but returned no rows.
        </p>
      ) : single ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {result.columns.map((c, i) => (
            <div key={c} className="rounded-xl bg-muted/40 p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {c.replace(/_/g, " ")}
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatValue(c, result.rows[0][i])}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <SqlChart result={result} chart={answer.chart} />
      )}

      {!empty && !single && <DataTable answer={answer} />}

      <SqlPanel answer={answer} />
    </article>
  );
}

function DataTable({ answer }: { answer: Ok }) {
  const { columns, rows, truncated } = answer.result;
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 10);
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Table2 className="h-4 w-4 text-muted-foreground" /> Data
      </p>
      <div className="max-h-96 overflow-auto rounded-xl border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted/80 backdrop-blur">
            <tr>
              {columns.map((c) => (
                <th
                  key={c}
                  scope="col"
                  className="whitespace-nowrap px-3 py-2 text-left font-medium"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, ROWS_SHOWN).map((r, i) => (
              <tr key={`${i}-${String(r[0])}`} className="border-t">
                {r.map((v, j) => (
                  <td
                    key={columns[j]}
                    className={`whitespace-nowrap px-3 py-1.5 ${typeof v === "number" ? "text-right tabular-nums" : ""}`}
                  >
                    {formatValue(columns[j], v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <button
          type="button"
          onClick={() => setAll((a) => !a)}
          className="text-xs text-primary hover:underline"
        >
          {all
            ? "Show fewer rows"
            : `Show ${Math.min(rows.length, ROWS_SHOWN)} rows`}
          {truncated ? " (results are capped at 200)" : ""}
        </button>
      )}
    </div>
  );
}

function SqlPanel({ answer }: { answer: Ok }) {
  const [copied, setCopied] = useState(false);
  const dialects = { SQLite: answer.sql, ...answer.dialects };
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_240px]">
      <div className="min-w-0 space-y-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Database className="h-4 w-4 text-muted-foreground" /> The SQL it
          wrote
        </p>
        <Tabs key={answer.sql} defaultValue="SQLite">
          <TabsList className="flex-wrap">
            {Object.keys(dialects).map((d) => (
              <TabsTrigger key={d} value={d} className="text-xs">
                {d}
              </TabsTrigger>
            ))}
          </TabsList>
          {Object.entries(dialects).map(([d, sql]) => (
            <TabsContent key={d} value={d}>
              <div className="relative">
                <pre className="max-h-80 overflow-auto rounded-xl bg-muted/50 p-4 text-xs leading-relaxed">
                  <code>{sql}</code>
                </pre>
                <button
                  type="button"
                  aria-label="Copy SQL"
                  onClick={() => {
                    navigator.clipboard.writeText(sql);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="absolute right-2 top-2 rounded-md border bg-background/80 p-1.5 text-muted-foreground hover:text-foreground"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </TabsContent>
          ))}
        </Tabs>
        <p className="text-xs text-muted-foreground">
          {answer.explanation} Only SQLite runs here; the other dialects are
          translated by sqlglot to show the same query on your warehouse.
        </p>
      </div>
      <div className="space-y-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="h-4 w-4 text-muted-foreground" /> Checks
          before it ran
        </p>
        <ul className="space-y-1.5 text-xs">
          {answer.checks.map((c) => (
            <li key={c} className="flex gap-2">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{c}</span>
            </li>
          ))}
        </ul>
        {answer.repaired.length > 0 && (
          <details className="rounded-lg border p-2 text-xs">
            <summary className="flex cursor-pointer items-center gap-1.5">
              <Wrench className="h-3.5 w-3.5" /> Self-corrected{" "}
              {answer.repaired.length}×
            </summary>
            {answer.repaired.map((r) => (
              <p key={r.sql} className="mt-2 text-muted-foreground">
                First try was rejected: {r.error}
              </p>
            ))}
          </details>
        )}
      </div>
    </div>
  );
}

function SchemaPanel({ schema }: { schema: SqlSchema | null }) {
  if (!schema) return null;
  return (
    <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
      <p className="flex items-center gap-2 text-sm font-medium">
        <Database className="h-4 w-4 text-muted-foreground" /> Sample database
      </p>
      <p className="text-xs text-muted-foreground">
        A fictional outdoor-gear retailer in India, Jan 2025 to Nov 2026.
        Amounts in INR. Read-only.
      </p>
      <div className="space-y-2">
        {schema.tables.map((t) => (
          <details key={t.name} className="group rounded-xl border px-3 py-2">
            <summary className="flex cursor-pointer list-none items-center justify-between text-sm">
              <span className="font-mono">{t.name}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {t.rows.toLocaleString("en-IN")} rows
                <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" />
              </span>
            </summary>
            <ul className="mt-2 space-y-0.5 font-mono text-xs text-muted-foreground">
              {t.columns.map((c) => (
                <li key={c.name}>
                  {c.name}{" "}
                  <span className="opacity-60">{c.type.toLowerCase()}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      <Link
        href="/architect"
        className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm transition hover:border-primary"
      >
        <span>
          <span className="block font-medium">Want this on your data?</span>
          <span className="text-xs text-muted-foreground">
            Design it with my AI architect
          </span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
      </Link>
    </aside>
  );
}
