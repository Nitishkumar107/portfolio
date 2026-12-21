"use client";

import {
  CalendarClock,
  Check,
  Download,
  FileText,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { architectureMermaid } from "@/lib/architecture";
import type { Proposal } from "@/lib/proposal";

type Options = {
  users: string[];
  data: string[];
  deployment: string[];
  integrations: string[];
  timeline: string[];
  budget: string[];
};

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;

const PROGRESS = [
  "Reading your requirements…",
  "Checking similar projects I have delivered…",
  "Choosing components and deployment…",
  "Planning delivery phases…",
  "Pricing it against my service packages…",
];

const inputClass =
  "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

function Chips({
  label,
  options,
  value,
  onChange,
  multi = false,
}: {
  label: string;
  options: string[];
  value: string | string[];
  onChange: (v: string | string[]) => void;
  multi?: boolean;
}) {
  const selected = (o: string) =>
    multi ? (value as string[]).includes(o) : value === o;
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o}
            type="button"
            aria-pressed={selected(o)}
            onClick={() => {
              if (!multi) return onChange(o);
              const list = value as string[];
              onChange(
                list.includes(o) ? list.filter((x) => x !== o) : [...list, o],
              );
            }}
            className={`rounded-full border px-3 py-1.5 text-sm transition ${selected(o) ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/60"}`}
          >
            {o}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function ArchitectWizard({
  options,
  calLink,
}: {
  options: Options;
  calLink: string;
}) {
  const [intake, setIntake] = useState({
    need: "",
    industry: "",
    users: options.users[1],
    data: options.data[0],
    deployment: options.deployment[2],
    integrations: [] as string[],
    timeline: options.timeline[1],
    budget: options.budget[4],
  });
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    proposal: Proposal;
    sig: string;
  } | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (status !== "loading") return;
    setStep(0);
    const t = setInterval(
      () => setStep((s) => Math.min(s + 1, PROGRESS.length - 1)),
      4500,
    );
    return () => clearInterval(t);
  }, [status]);

  const set =
    <K extends keyof typeof intake>(k: K) =>
    (v: (typeof intake)[K]) =>
      setIntake((p) => ({ ...p, [k]: v }));

  async function generate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus("loading");
    try {
      const res = await fetch("/api/ai/scope", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(intake),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setResult(data);
      setStatus("done");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setStatus("idle");
    }
  }

  if (status === "done" && result) {
    return (
      <ProposalView
        {...result}
        calLink={calLink}
        onRestart={() => {
          setResult(null);
          setStatus("idle");
        }}
      />
    );
  }

  return (
    <form
      onSubmit={generate}
      className="space-y-8 rounded-3xl border bg-card/50 p-6 md:p-10"
    >
      <div className="space-y-2">
        <label htmlFor="need" className="text-sm font-medium">
          What do you want AI to do for your business?
        </label>
        <textarea
          id="need"
          required
          minLength={20}
          maxLength={2000}
          rows={5}
          value={intake.need}
          onChange={(e) => set("need")(e.target.value)}
          placeholder="e.g. Our support team answers the same questions about orders and returns all day. We want a WhatsApp and website assistant that answers from our policies and order database, and hands over to a human when needed."
          className={inputClass}
        />
        <p className="text-xs text-muted-foreground">
          {intake.need.length}/2000 · the more concrete, the better the design
        </p>
      </div>
      <div className="space-y-2">
        <label htmlFor="industry" className="text-sm font-medium">
          Industry <span className="text-muted-foreground">(optional)</span>
        </label>
        <input
          id="industry"
          maxLength={80}
          value={intake.industry}
          onChange={(e) => set("industry")(e.target.value)}
          placeholder="e.g. Healthcare, retail, logistics"
          className={inputClass}
        />
      </div>
      <div className="grid gap-8 md:grid-cols-2">
        <Chips
          label="How many people will use it?"
          options={options.users}
          value={intake.users}
          onChange={(v) => set("users")(v as string)}
        />
        <Chips
          label="What data will it use?"
          options={options.data}
          value={intake.data}
          onChange={(v) => set("data")(v as string)}
        />
        <Chips
          label="Where should it run?"
          options={options.deployment}
          value={intake.deployment}
          onChange={(v) => set("deployment")(v as string)}
        />
        <Chips
          label="When do you need it?"
          options={options.timeline}
          value={intake.timeline}
          onChange={(v) => set("timeline")(v as string)}
        />
      </div>
      <Chips
        label="What should it connect to? (pick any)"
        options={options.integrations}
        value={intake.integrations}
        onChange={(v) => set("integrations")(v as string[])}
        multi
      />
      <Chips
        label="Budget range"
        options={options.budget}
        value={intake.budget}
        onChange={(v) => set("budget")(v as string)}
      />

      {error && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={status === "loading" || intake.need.trim().length < 20}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-50"
        >
          {status === "loading" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {status === "loading"
            ? "Designing your solution…"
            : "Design my solution"}
        </button>
        {status === "loading" ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {PROGRESS[step]}{" "}
            <span className="opacity-70">(about 20 seconds)</span>
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Free, no sign-up. Runs on my private GPU.
          </p>
        )}
      </div>
    </form>
  );
}

function ProposalView({
  proposal,
  sig,
  calLink,
  onRestart,
}: {
  proposal: Proposal;
  sig: string;
  calLink: string;
  onRestart: () => void;
}) {
  const { brief, estimate, roi } = proposal;
  const chart = useMemo(
    () => architectureMermaid(brief.components),
    [brief.components],
  );
  const weeks = brief.phases.reduce((n, p) => n + p.weeks, 0);
  const [downloading, setDownloading] = useState(false);

  async function downloadPdf() {
    setDownloading(true);
    try {
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposal, sig }),
      });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), {
        href: url,
        download: `AI-solution-proposal-${proposal.id.slice(0, 8)}.pdf`,
      });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      alert("The PDF could not be created. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-10">
      <section className="space-y-4 rounded-3xl border bg-card/50 p-6 md:p-10">
        <p className="text-sm font-medium text-primary">
          {proposal.service.title}
        </p>
        <h2 className="text-3xl font-bold tracking-tight">{brief.title}</h2>
        <p className="text-lg text-muted-foreground">{brief.summary}</p>
        <div className="grid gap-4 pt-4 sm:grid-cols-3">
          <div className="rounded-2xl border p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Indicative price
            </p>
            <p className="mt-1 text-2xl font-bold text-primary">
              {usd(estimate.low)} – {usd(estimate.high)}
            </p>
            {estimate.custom && (
              <p className="mt-1 text-xs text-muted-foreground">
                Beyond the standard package: custom quote
              </p>
            )}
          </div>
          <div className="rounded-2xl border p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Timeline
            </p>
            <p className="mt-1 text-2xl font-bold">about {weeks} weeks</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {brief.phases.length} phases · {brief.complexity} complexity
            </p>
          </div>
          <div className="rounded-2xl border p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Deployment
            </p>
            <p className="mt-1 text-2xl font-bold capitalize">
              {brief.deployment}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {brief.deployment_reason}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-4">
          <button
            type="button"
            onClick={downloadPdf}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}{" "}
            Download PDF proposal
          </button>
          <a
            href="#book"
            className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 font-medium hover:border-primary"
          >
            <CalendarClock className="h-4 w-4" /> Discuss it on a call
          </a>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-4 w-4" /> Start over
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-2xl font-bold">Architecture</h3>
        <div className="overflow-x-auto rounded-3xl border bg-card/50 p-4">
          <MermaidDiagram chart={chart} />
        </div>
        {brief.stack.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {brief.stack.map((t) => (
              <span key={t} className="rounded-full border px-3 py-1 text-sm">
                {t}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h3 className="text-2xl font-bold">Delivery plan</h3>
        <ol className="grid gap-4 md:grid-cols-2">
          {brief.phases.map((p, i) => (
            <li key={p.name} className="rounded-2xl border p-5">
              <p className="text-sm text-primary">
                Phase {i + 1} · {p.weeks} {p.weeks === 1 ? "week" : "weeks"}
              </p>
              <p className="mt-1 font-semibold">{p.name}</p>
              <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                {p.deliverables.map((d) => (
                  <li key={d} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {d}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="space-y-3 rounded-2xl border p-5">
          <h3 className="font-semibold">How the price is built</h3>
          <dl className="space-y-1 text-sm">
            {estimate.factors.map((f) => (
              <div
                key={f.label}
                className="flex justify-between border-b border-dashed py-1"
              >
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted-foreground">
            Indicative estimate. The final quote follows a short scoping call.
          </p>
        </section>
        {roi && (
          <section className="space-y-3 rounded-2xl border p-5">
            <h3 className="font-semibold">
              Running cost: own GPU vs cloud API
            </h3>
            <p className="text-sm">
              About {roi.queriesPerMonth.toLocaleString("en-US")} questions a
              month cost about <b>{usd(roi.cloudMonthly)}/month</b> on a cloud
              LLM API. A private GPU server costs about {usd(roi.serverCost)}{" "}
              once plus {usd(roi.onPremUpkeep)}/month.
            </p>
            <p className="text-sm font-medium text-primary">
              {roi.paybackMonths
                ? `It pays for itself in about ${roi.paybackMonths} months, and your data never leaves your network.`
                : "At this volume the cloud API is cheaper. Choose on-prem only for privacy or compliance."}
            </p>
            <p className="text-xs text-muted-foreground">
              Assumptions: {roi.assumptions.join("; ")}.
            </p>
          </section>
        )}
      </div>

      {(brief.risks.length > 0 || brief.relevant_work.length > 0) && (
        <div className="grid gap-6 md:grid-cols-2">
          {brief.risks.length > 0 && (
            <section className="space-y-3 rounded-2xl border p-5">
              <h3 className="font-semibold">Risks to plan for</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                {brief.risks.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </section>
          )}
          {brief.relevant_work.length > 0 && (
            <section className="space-y-3 rounded-2xl border p-5">
              <h3 className="font-semibold">Similar work I have delivered</h3>
              <ul className="space-y-2 text-sm">
                {brief.relevant_work.map((w) => (
                  <li key={w.url}>
                    <Link
                      href={w.url}
                      className="inline-flex items-center gap-2 text-primary hover:underline"
                    >
                      <FileText className="h-4 w-4" />
                      {w.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      <LeadForm proposal={proposal} sig={sig} calLink={calLink} />
    </div>
  );
}

function LeadForm({
  proposal,
  sig,
  calLink,
}: {
  proposal: Proposal;
  sig: string;
  calLink: string;
}) {
  const [form, setForm] = useState({
    name: "",
    email: "",
    company: "",
    consent: false,
    website: "",
  });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [leadId, setLeadId] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, proposal, sig }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not send");
      setLeadId(data.leadId ?? null);
      setState("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send");
      setState("idle");
    }
  }

  const bookingUrl = useMemo(() => {
    if (!calLink) return null;
    const url = new URL(
      calLink.startsWith("http")
        ? calLink
        : `https://cal.com/${calLink.replace(/^\/+/, "")}`,
    );
    if (form.name) url.searchParams.set("name", form.name);
    if (form.email) url.searchParams.set("email", form.email);
    url.searchParams.set(
      "notes",
      `About: ${proposal.brief.title} (ref ${proposal.id.slice(0, 8)})`,
    );
    if (leadId) url.searchParams.set("metadata[leadId]", leadId);
    return url.toString();
  }, [calLink, form.name, form.email, leadId, proposal]);

  return (
    <section
      id="book"
      className="scroll-mt-24 rounded-3xl border border-primary/40 bg-primary/5 p-6 md:p-10"
    >
      {state === "sent" ? (
        <div className="space-y-4">
          <h3 className="text-2xl font-bold">
            Thanks, {form.name.split(" ")[0]}. I have your brief.
          </h3>
          <p className="text-muted-foreground">
            I will review it and reply by email within one working day.
          </p>
          {bookingUrl && (
            <a
              href={bookingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90"
            >
              <CalendarClock className="h-4 w-4" /> Pick a time for a 30-minute
              call
            </a>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <div>
            <h3 className="text-2xl font-bold">Want to build this?</h3>
            <p className="mt-1 text-muted-foreground">
              Send me this brief and book a free 30-minute call. I reply within
              one working day.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <input
              required
              minLength={2}
              maxLength={80}
              placeholder="Your name"
              aria-label="Your name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClass}
            />
            <input
              required
              type="email"
              maxLength={120}
              placeholder="Work email"
              aria-label="Work email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClass}
            />
            <input
              maxLength={100}
              placeholder="Company (optional)"
              aria-label="Company"
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              className={inputClass}
            />
          </div>
          {/* honeypot: hidden from people, bots fill it */}
          <input
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            className="hidden"
            name="website"
            value={form.website}
            onChange={(e) => setForm({ ...form, website: e.target.value })}
          />
          <label className="flex items-start gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              required
              checked={form.consent}
              onChange={(e) => setForm({ ...form, consent: e.target.checked })}
              className="mt-1"
            />
            I agree to be contacted about this project. My details are stored
            privately and never shared.
          </label>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <button
            type="submit"
            disabled={state === "sending"}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {state === "sending" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}{" "}
            Send brief{calLink ? " and book a call" : ""}
          </button>
        </form>
      )}
    </section>
  );
}
