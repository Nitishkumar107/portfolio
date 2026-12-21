import { CalendarClock, Mail, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isOwner } from "@/lib/leads/owner";
import {
  LEAD_STATUSES,
  LEADS_DATASET,
  type Lead,
  listLeads,
} from "@/lib/leads/store";
import { cachedMatch, listPitches, type Pitch } from "@/lib/pitch";
import { regeneratePitchAction, updateLeadAction } from "./actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Leads",
  robots: { index: false, follow: false },
};

const usd = (n: number) => `$${n.toLocaleString("en-US")}`;
const STATUS_STYLE: Record<string, string> = {
  new: "bg-primary/15 text-primary",
  contacted: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  "call-booked": "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  proposal: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
  won: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  lost: "bg-muted text-muted-foreground",
};

type Brief = {
  title?: string;
  deployment?: string;
  questions_for_call?: string[];
};

export default async function DashboardPage() {
  // Anyone who is not the owner gets a plain 404: the page doesn't admit it exists.
  if (!(await isOwner())) notFound();

  let leads: Lead[] = [];
  let pitches: Pitch[] = [];
  let loadError: string | null = null;
  try {
    [leads, pitches] = await Promise.all([listLeads(), listPitches()]);
  } catch (error) {
    loadError = error instanceof Error ? error.message : String(error);
  }
  const open = leads.filter((l) => !["won", "lost"].includes(l.status));
  const pipeline = open.reduce((sum, l) => sum + (l.estimate?.low ?? 0), 0);
  const stats = [
    { label: "Leads", value: leads.length },
    { label: "New", value: leads.filter((l) => l.status === "new").length },
    {
      label: "Calls booked",
      value: leads.filter((l) => l.bookings?.length).length,
    },
    { label: "Open pipeline (low end)", value: usd(pipeline) },
  ];

  return (
    <main className="container mx-auto max-w-6xl px-6 py-12">
      <h1 className="text-3xl font-bold tracking-tight">Leads</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Private Sanity dataset “{LEADS_DATASET}”, newest first.
      </p>

      {loadError && (
        <p className="mt-6 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          Could not load leads: {loadError}. Check that the “{LEADS_DATASET}”
          dataset exists and SANITY_API_TOKEN can read it.
        </p>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {s.label}
            </p>
            <p className="mt-1 text-2xl font-bold">{s.value}</p>
          </div>
        ))}
      </div>

      <section className="mt-10">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-xl font-bold">Pitch links</h2>
          <a
            href="/studio/private"
            className="text-sm text-primary hover:underline"
          >
            New pitch in Studio
          </a>
        </div>
        {pitches.length === 0 && !loadError && (
          <p className="mt-2 text-sm text-muted-foreground">
            No pitch links yet. Create one in the Studio (Pitches and leads
            workspace).
          </p>
        )}
        <ul className="mt-4 space-y-3">
          {pitches.map((p) => {
            const match = cachedMatch(p);
            const last = p.opens?.at(-1);
            return (
              <li key={p._id} className="rounded-2xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {p.company}
                      {p.role ? (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {p.role}
                        </span>
                      ) : null}
                      {p.active === false && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          (paused)
                        </span>
                      )}
                    </p>
                    <a
                      href={`/for/${p.slug}?preview=1`}
                      className="text-sm text-primary hover:underline"
                    >
                      /for/{p.slug}
                    </a>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span>{p.opens?.length ?? 0} opens</span>
                    {last && (
                      <span className="text-muted-foreground">
                        last {new Date(last.at).toLocaleString("en-GB")} ·{" "}
                        {last.device}
                      </span>
                    )}
                    <span
                      className={match ? "text-emerald-600" : "text-amber-600"}
                    >
                      {match ? `fit ${match.score}%` : "not generated"}
                    </span>
                    <form action={regeneratePitchAction}>
                      <input type="hidden" name="id" value={p._id} />
                      <button
                        type="submit"
                        className="rounded-lg border px-3 py-1 hover:border-primary"
                      >
                        {match ? "Regenerate" : "Generate"}
                      </button>
                    </form>
                  </div>
                </div>
                {p.questions?.length ? (
                  <details className="mt-2 text-sm">
                    <summary className="cursor-pointer text-primary">
                      {p.questions.length} questions asked to your twin
                    </summary>
                    <ul className="mt-2 space-y-1 text-muted-foreground">
                      {p.questions.map((q) => (
                        <li key={q._key}>
                          {new Date(q.at).toLocaleString("en-GB")}: {q.text}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <h2 className="mt-10 text-xl font-bold">Leads</h2>
      <ul className="mt-4 space-y-4">
        {leads.length === 0 && !loadError && (
          <li className="text-muted-foreground">No leads yet.</li>
        )}
        {leads.map((lead) => {
          const brief = lead.brief as Brief | undefined;
          return (
            <li key={lead._id} className="rounded-2xl border p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[lead.status] ?? ""}`}
                    >
                      {lead.status}
                    </span>
                    <span
                      className="rounded-full border px-2.5 py-0.5 text-xs"
                      title="budget × fit × urgency"
                    >
                      score {lead.score}
                    </span>
                    {lead.source === "ai-architect" && (
                      <span className="inline-flex items-center gap-1 text-xs text-primary">
                        <Sparkles className="h-3 w-3" /> AI architect
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {new Date(lead._createdAt).toLocaleString("en-GB")}
                    </span>
                  </div>
                  <p className="font-semibold">
                    {lead.name}
                    {lead.company ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {lead.company}
                      </span>
                    ) : null}
                  </p>
                  <a
                    href={`mailto:${lead.email}`}
                    className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                  >
                    <Mail className="h-3.5 w-3.5" /> {lead.email}
                  </a>
                </div>
                {lead.estimate && (
                  <p className="text-right text-lg font-bold text-primary">
                    {usd(lead.estimate.low)} – {usd(lead.estimate.high)}
                    {lead.estimate.custom && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        custom quote
                      </span>
                    )}
                  </p>
                )}
              </div>

              {brief?.title && (
                <p className="mt-3 font-medium">
                  {brief.title}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({brief.deployment})
                  </span>
                </p>
              )}
              {lead.message && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                  {lead.message}
                </p>
              )}
              {brief?.questions_for_call?.length ? (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-primary">
                    Questions for the call
                  </summary>
                  <ul className="mt-2 list-disc pl-5 text-muted-foreground">
                    {brief.questions_for_call.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
              {lead.bookings?.map((b) => (
                <p
                  key={b.uid ?? b.start}
                  className="mt-2 flex items-center gap-2 text-sm"
                >
                  <CalendarClock className="h-4 w-4 text-amber-500" />{" "}
                  {b.title ?? "Call"} ·{" "}
                  {new Date(b.start).toLocaleString("en-GB")}
                </p>
              ))}

              <form
                action={updateLeadAction}
                className="mt-4 flex flex-wrap items-center gap-2"
              >
                <input type="hidden" name="id" value={lead._id} />
                <select
                  name="status"
                  defaultValue={lead.status}
                  aria-label="Status"
                  className="rounded-lg border bg-background px-2 py-1.5 text-sm"
                >
                  {LEAD_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  name="notes"
                  defaultValue={lead.notes ?? ""}
                  placeholder="Private notes"
                  aria-label="Notes"
                  className="min-w-0 flex-1 rounded-lg border bg-background px-3 py-1.5 text-sm"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:opacity-90"
                >
                  Save
                </button>
              </form>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
