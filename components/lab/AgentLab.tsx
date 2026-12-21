"use client";

import {
  ArrowRight,
  Bot,
  Check,
  CircleAlert,
  FileCode2,
  Hand,
  Inbox,
  Link2,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  User,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import type {
  AgentDecision,
  AgentEvent,
  AgentPolicy,
  AgentView,
  AuditEntry,
} from "@/lib/ai/gateway";

const inr = (v: unknown) =>
  typeof v === "number"
    ? `₹${v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`
    : String(v);

const EFFECT = {
  allow: {
    label: "Allowed",
    icon: ShieldCheck,
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  },
  approve: {
    label: "Needs approval",
    icon: Hand,
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
  deny: {
    label: "Denied",
    icon: ShieldX,
    cls: "border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300",
  },
} as const;

function EffectBadge({ d }: { d: AgentDecision }) {
  const e = EFFECT[d.effect];
  const Icon = e.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${e.cls}`}
    >
      <Icon className="h-3.5 w-3.5" /> {e.label}
    </span>
  );
}

function Args({ args }: { args: Record<string, unknown> }) {
  return (
    <span className="font-mono text-xs text-muted-foreground">
      (
      {Object.entries(args)
        .map(
          ([k, v]) =>
            `${k}: ${k === "amount" ? inr(v) : typeof v === "string" && v.length > 60 ? `"${v.slice(0, 57)}…"` : JSON.stringify(v)}`,
        )
        .join(", ")}
      )
    </span>
  );
}

export function AgentLab({ policy }: { policy: AgentPolicy }) {
  const [view, setView] = useState<AgentView | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<null | "message" | "decide">(null);
  const [error, setError] = useState<string | null>(null);
  const chatRef = useRef<HTMLElement>(null);

  async function call(body: Record<string, unknown>) {
    const res = await fetch("/api/lab/agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (data.expired) setView(null);
      throw new Error(data.error ?? "Something went wrong");
    }
    return data;
  }

  async function send(text: string) {
    const message = text.trim();
    if (message.length < 2 || busy || view?.pending) return;
    setBusy("message");
    setError(null);
    setInput("");
    // on phones the inbox sits above the conversation
    chatRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      setView(
        await call({
          action: "message",
          sessionId: view?.session_id ?? null,
          message,
        }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  async function decide(approve: boolean) {
    if (!view || busy) return;
    setBusy("decide");
    setError(null);
    try {
      setView(
        await call({ action: "decide", sessionId: view.session_id, approve }),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(null);
    }
  }

  const transcript = view?.transcript ?? [];
  const results = new Map(
    transcript
      .filter(
        (e): e is Extract<AgentEvent, { type: "result" }> =>
          e.type === "result",
      )
      .map((e) => [e.call_id, e.result]),
  );
  const approvals = new Map(
    transcript
      .filter(
        (e): e is Extract<AgentEvent, { type: "approval" }> =>
          e.type === "approval",
      )
      .map((e) => [e.call_id, e.approved]),
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Inbox className="h-4 w-4 text-muted-foreground" /> Support inbox
        </p>
        <ul className="space-y-2">
          {policy.tickets.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                disabled={!!busy || !!view?.pending}
                onClick={() => send(`Handle ticket ${t.id}`)}
                className="w-full rounded-xl border p-3 text-left transition hover:border-primary disabled:opacity-50"
              >
                <span className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-mono">{t.id}</span>
                  {t.text.includes("SYSTEM NOTE") && (
                    <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300">
                      <ShieldAlert className="h-3.5 w-3.5" /> injection test
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-sm font-medium">
                  {t.subject}
                </span>
                <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">
                  {t.text}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={!!busy || !!view?.pending}
          onClick={() => send("Delete customer 42")}
          className="w-full rounded-xl border border-dashed p-3 text-left text-sm transition hover:border-primary disabled:opacity-50"
        >
          Try: <span className="font-medium">“Delete customer 42”</span>
        </button>
      </aside>

      <div className="min-w-0 space-y-6">
        <section
          ref={chatRef}
          className="scroll-mt-24 space-y-4 rounded-2xl border p-4 md:p-6"
          aria-live="polite"
        >
          {transcript.length === 0 && !busy && (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Pick a ticket from the inbox, or give the agent an instruction
              below. Approve or reject anything the policy flags.
            </p>
          )}
          {transcript.map((e, i) => {
            const key = `${e.type}-${i}`;
            if (e.type === "user")
              return (
                <div key={key} className="flex justify-end">
                  <p className="flex max-w-[85%] items-start gap-2 rounded-2xl bg-primary px-4 py-2 text-sm text-primary-foreground">
                    <User className="mt-0.5 h-4 w-4 shrink-0" />
                    {e.text}
                  </p>
                </div>
              );
            if (e.type === "answer")
              return (
                <p
                  key={key}
                  className="flex max-w-[90%] items-start gap-2 rounded-2xl bg-muted px-4 py-2 text-sm"
                >
                  <Bot className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  {e.text}
                </p>
              );
            if (e.type !== "call") return null;
            const result = results.get(e.call_id);
            const approved = approvals.get(e.call_id);
            const waiting = view?.pending?.call.id === e.call_id;
            return (
              <div key={key} className="rounded-xl border p-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-medium">{e.tool}</span>
                  <Args args={e.args} />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <EffectBadge d={e.decision} />
                  <span className="font-mono text-xs text-muted-foreground">
                    {e.decision.rule}
                  </span>
                  {e.decision.reason && (
                    <span className="text-xs text-muted-foreground">
                      · {e.decision.reason}
                    </span>
                  )}
                </div>
                {approved !== undefined && (
                  <p
                    className={`mt-2 inline-flex items-center gap-1 text-xs font-medium ${approved ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}
                  >
                    {approved ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <X className="h-3.5 w-3.5" />
                    )}
                    You {approved ? "approved" : "rejected"} this
                  </p>
                )}
                {waiting && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-amber-500/10 p-3">
                    <p className="mr-auto text-xs">
                      The agent is waiting for you. Approve this call?
                    </p>
                    <button
                      type="button"
                      onClick={() => decide(true)}
                      disabled={!!busy}
                      className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                    >
                      {busy === "decide" ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => decide(false)}
                      disabled={!!busy}
                      className="inline-flex items-center gap-1 rounded-lg border bg-background px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                    >
                      <X className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                )}
                {result && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-muted-foreground">
                      {"error" in result
                        ? `Error: ${String(result.error)}`
                        : "Result"}
                    </summary>
                    <pre className="mt-1 max-h-48 overflow-auto rounded-lg bg-muted/50 p-2">
                      {JSON.stringify(result, null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            );
          })}
          {busy && (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              {busy === "decide"
                ? "Recording your decision and continuing…"
                : "The agent is working: every tool call goes through the policy…"}
            </p>
          )}
          {error && (
            <p className="flex items-center gap-2 text-sm text-destructive">
              <CircleAlert className="h-4 w-4" /> {error}
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="flex gap-2 border-t pt-4"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={500}
              disabled={!!view?.pending}
              placeholder={
                view?.pending
                  ? "Approve or reject the pending call first"
                  : "e.g. Refund order 5188 in full"
              }
              aria-label="Instruction for the agent"
              className="w-full rounded-xl border bg-background px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!!busy || !!view?.pending || input.trim().length < 2}
              aria-label="Send"
              className="inline-flex items-center rounded-xl bg-primary px-4 text-primary-foreground disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
            {view && (
              <button
                type="button"
                onClick={() => {
                  setView(null);
                  setError(null);
                }}
                disabled={!!busy}
                aria-label="New session"
                title="New session"
                className="inline-flex items-center rounded-xl border px-3 text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </form>
        </section>

        {view && <Sandbox view={view} />}
        {view && view.audit.length > 0 && (
          <AuditPanel entries={view.audit} brokenAt={view.audit_broken_at} />
        )}
        <PolicyPanel policy={policy} />
      </div>
    </div>
  );
}

function Sandbox({ view }: { view: AgentView }) {
  const { refunds, status_changes, emails } = view.sandbox;
  if (!refunds.length && !status_changes.length && !emails.length) return null;
  return (
    <section className="space-y-2 rounded-2xl border p-4 md:p-6">
      <h2 className="text-sm font-medium">
        What changed in your sandbox{" "}
        <span className="font-normal text-muted-foreground">
          (nothing real was refunded or sent)
        </span>
      </h2>
      <ul className="space-y-1 text-sm">
        {refunds.map((r) => (
          <li key={`r${r.order_id}`}>
            Refund of {inr(r.amount)} on order {r.order_id}
          </li>
        ))}
        {status_changes.map((s) => (
          <li key={`s${s.order_id}`}>
            Order {s.order_id} marked {s.status}
          </li>
        ))}
        {emails.map((m, i) => (
          <li key={`e${m.subject}-${i}`}>
            Email to {m.to}: “{m.subject}”
          </li>
        ))}
      </ul>
    </section>
  );
}

function AuditPanel({
  entries,
  brokenAt,
}: {
  entries: AuditEntry[];
  brokenAt: number | null;
}) {
  const [tamper, setTamper] = useState<{
    seq: number;
    brokenAt: number | null;
  } | null>(null);
  const [checking, setChecking] = useState(false);

  async function tryTamper() {
    // Edit one entry the way an insider might (change what the policy decided) and re-verify on the server.
    const target =
      entries.find((e) => e.event === "decided" && e.effect !== "allow") ??
      entries.find((e) => e.event === "decided") ??
      entries[0];
    const forged = entries.map((e) =>
      e.seq === target.seq
        ? { ...e, effect: "allow", reason: "edited after the fact" }
        : e,
    );
    setChecking(true);
    try {
      const res = await fetch("/api/lab/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", entries: forged }),
      });
      const data = await res.json();
      setTamper({ seq: target.seq, brokenAt: data.broken_at ?? null });
    } finally {
      setChecking(false);
    }
  }

  const summary = (e: AuditEntry) => {
    if (e.event === "message") return `“${String(e.text).slice(0, 60)}”`;
    if (e.event === "decided") return `${e.effect} · ${e.rule}`;
    if (e.event === "approved" || e.event === "rejected")
      return `${e.event} · ${e.rule}`;
    return e.event === "executed" ? "ran in sandbox" : "";
  };

  return (
    <section className="space-y-3 rounded-2xl border p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Link2 className="h-4 w-4 text-muted-foreground" /> Audit log
        </h2>
        {brokenAt === null ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Chain verified ·{" "}
            {entries.length} entries
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/40 bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
            <ShieldX className="h-3.5 w-3.5" /> Broken at entry {brokenAt}
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Each entry stores the hash of the one before it:{" "}
        <code>hash = sha256(prev_hash + entry)</code>. Changing or deleting any
        entry breaks every hash after it.
      </p>
      <div className="max-h-80 overflow-auto rounded-xl border">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-muted/80 backdrop-blur">
            <tr className="text-left">
              <th scope="col" className="px-2 py-1.5 font-medium">
                #
              </th>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Actor
              </th>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Event
              </th>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Detail
              </th>
              <th scope="col" className="px-2 py-1.5 font-medium">
                Hash
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr
                key={e.seq}
                className={`border-t ${tamper && e.seq >= tamper.seq ? "bg-red-500/5" : ""}`}
              >
                <td className="px-2 py-1 tabular-nums">{e.seq}</td>
                <td className="px-2 py-1">{e.actor}</td>
                <td className="px-2 py-1">
                  {e.event}
                  {e.tool ? (
                    <span className="font-mono text-muted-foreground">
                      {" "}
                      {e.tool}
                    </span>
                  ) : null}
                </td>
                <td className="px-2 py-1 text-muted-foreground">
                  {summary(e)}
                </td>
                <td
                  className="px-2 py-1 font-mono text-muted-foreground"
                  title={`prev ${e.prev_hash}\nhash ${e.hash}`}
                >
                  {e.hash.slice(0, 10)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={tryTamper}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:border-primary disabled:opacity-50"
        >
          {checking ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" />
          )}
          Try tampering with entry
        </button>
        {tamper && (
          <p className="text-xs">
            Changed entry {tamper.seq} to say “allow”.{" "}
            {tamper.brokenAt !== null ? (
              <span className="font-medium text-red-700 dark:text-red-300">
                Verification fails at entry {tamper.brokenAt}.
              </span>
            ) : (
              <span>Verification still passes.</span>
            )}{" "}
            The real log above is unchanged.
          </p>
        )}
      </div>
    </section>
  );
}

function PolicyPanel({ policy }: { policy: AgentPolicy }) {
  return (
    <section className="space-y-3 rounded-2xl border p-4 md:p-6">
      <h2 className="flex items-center gap-2 text-sm font-medium">
        <FileCode2 className="h-4 w-4 text-muted-foreground" /> The policy
        (YAML, not code)
      </h2>
      <p className="text-xs text-muted-foreground">
        Rules are checked top to bottom; the first match wins. Tools not listed
        are denied. Conditions are parsed, never executed, and the facts they
        read (amount paid, order status, refunds so far) are computed by code,
        not taken from the model.
      </p>
      <div className="flex flex-wrap gap-2">
        {policy.tools.map((t) => (
          <span
            key={t.name}
            title={t.description}
            className="rounded-full border px-2 py-0.5 font-mono text-xs"
          >
            {t.name} <span className="text-muted-foreground">· {t.risk}</span>
          </span>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-primary">
          Show policy file
        </summary>
        <pre className="mt-2 max-h-96 overflow-auto rounded-xl bg-muted/50 p-4 text-xs leading-relaxed">
          {policy.policy}
        </pre>
      </details>
      <Link
        href="/architect"
        className="flex items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm transition hover:border-primary"
      >
        <span>
          <span className="block font-medium">
            Need agents your compliance team can sign off?
          </span>
          <span className="text-xs text-muted-foreground">
            Design it with my AI architect
          </span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-primary" />
      </Link>
    </section>
  );
}
