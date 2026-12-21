"use client";

import {
  Download,
  FileText,
  Loader2,
  Mail,
  RotateCcw,
  ScanSearch,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { FitMatch } from "@/lib/ai/gateway";
import { FitReport } from "./FitReport";

type Report = {
  id: string;
  createdAt: string;
  company: string;
  match: FitMatch;
};

const PROGRESS = [
  "Reading the job description…",
  "Finding matching experience and projects…",
  "Checking every requirement against the evidence…",
  "Writing an honest summary…",
];

const inputClass =
  "w-full rounded-xl border bg-background px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

export function MatchTool({ email }: { email?: string }) {
  const [text, setText] = useState("");
  const [company, setCompany] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ report: Report; sig: string } | null>(
    null,
  );
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!loading) return;
    setStep(0);
    const t = setInterval(
      () => setStep((s) => Math.min(s + 1, PROGRESS.length - 1)),
      6000,
    );
    return () => clearInterval(t);
  }, [loading]);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, company }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setResult(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    if (!result) return;
    setDownloading(true);
    try {
      const res = await fetch("/api/match-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      });
      if (!res.ok) throw new Error();
      const url = URL.createObjectURL(await res.blob());
      const name =
        res.headers
          .get("Content-Disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "fit-report.pdf";
      Object.assign(document.createElement("a"), {
        href: url,
        download: name,
      }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setError("The PDF could not be created. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  if (result) {
    const { match } = result.report;
    const subject = encodeURIComponent(
      `${match.role || "Role"}${result.report.company ? ` at ${result.report.company}` : ""}`,
    );
    return (
      <div className="space-y-8">
        <div className="space-y-2">
          <p className="text-sm font-medium text-primary">
            {result.report.company || "Fit report"}
          </p>
          <h2 className="text-3xl font-bold tracking-tight">
            {match.role || "Your role"}
          </h2>
        </div>
        <FitReport match={match} />
        {match.projects.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xl font-semibold">Most relevant projects</h3>
            <div className="flex flex-wrap gap-3">
              {match.projects.map((p) => (
                <Link
                  key={p.url}
                  href={p.url}
                  className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm hover:border-primary"
                >
                  <FileText className="h-4 w-4 text-primary" /> {p.title}
                </Link>
              ))}
            </div>
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={download}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}{" "}
            Download fit report (PDF)
          </button>
          <a
            href="/resume.pdf"
            className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 font-medium hover:border-primary"
          >
            <FileText className="h-4 w-4" /> Resume
          </a>
          {email && (
            <a
              href={`mailto:${email}?subject=${subject}`}
              className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 font-medium hover:border-primary"
            >
              <Mail className="h-4 w-4" /> Contact me about this role
            </a>
          )}
          <button
            type="button"
            onClick={() => setResult(null)}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-4 w-4" /> Check another role
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={run}
      className="space-y-6 rounded-3xl border bg-card/50 p-6 md:p-10"
    >
      <div className="space-y-2">
        <label htmlFor="jd" className="text-sm font-medium">
          Job description
        </label>
        <textarea
          id="jd"
          required
          minLength={80}
          maxLength={8000}
          rows={12}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste the full job description here: responsibilities and requirements."
          className={inputClass}
        />
        <p className="text-xs text-muted-foreground">{text.length}/8000</p>
      </div>
      <div className="space-y-2">
        <label htmlFor="company" className="text-sm font-medium">
          Company <span className="text-muted-foreground">(optional)</span>
        </label>
        <input
          id="company"
          maxLength={120}
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          className={inputClass}
        />
      </div>
      {error && (
        <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          disabled={loading || text.trim().length < 80}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ScanSearch className="h-4 w-4" />
          )}
          {loading ? "Checking the fit…" : "Check my fit"}
        </button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {loading ? (
            <>
              {PROGRESS[step]}{" "}
              <span className="opacity-70">(about 25 seconds)</span>
            </>
          ) : (
            "Runs on my own GPU. The job description is not stored."
          )}
        </p>
      </div>
    </form>
  );
}
