import {
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  MinusCircle,
} from "lucide-react";
import Link from "next/link";
import type { FitMatch } from "@/lib/ai/gateway";

const STATUS = {
  strong: {
    label: "Strong",
    icon: CheckCircle2,
    className: "text-emerald-600 dark:text-emerald-400",
  },
  partial: {
    label: "Partial",
    icon: CircleDashed,
    className: "text-amber-600 dark:text-amber-400",
  },
  gap: {
    label: "Gap",
    icon: MinusCircle,
    className: "text-rose-600 dark:text-rose-400",
  },
} as const;

/** Requirement-by-requirement fit with evidence links. Shared by /match and pitch pages. */
export function FitReport({
  match,
  showSummary = true,
}: {
  match: FitMatch;
  showSummary?: boolean;
}) {
  const counts = {
    strong: match.requirements.filter((r) => r.status === "strong").length,
    partial: match.requirements.filter((r) => r.status === "partial").length,
    gap: match.requirements.filter((r) => r.status === "gap").length,
  };
  return (
    <div className="space-y-6">
      {showSummary && (
        <div className="flex flex-col gap-4 rounded-3xl border bg-card/50 p-6 sm:flex-row sm:items-center">
          <div className="text-center sm:w-36">
            <p className="text-5xl font-bold text-primary">{match.score}%</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {counts.strong} strong · {counts.partial} partial · {counts.gap}{" "}
              gap
            </p>
          </div>
          <p className="flex-1 text-muted-foreground">{match.summary}</p>
        </div>
      )}
      <ul className="divide-y rounded-3xl border">
        {match.requirements.map((r) => {
          const st = STATUS[r.status];
          const Icon = st.icon;
          return (
            <li key={r.requirement} className="flex gap-4 p-5">
              <Icon
                className={`mt-0.5 h-5 w-5 shrink-0 ${st.className}`}
                aria-hidden
              />
              <div className="min-w-0 space-y-1">
                <p className="font-medium">
                  {r.requirement}{" "}
                  <span
                    className={`ml-1 text-xs font-semibold uppercase ${st.className}`}
                  >
                    {st.label}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">{r.note}</p>
                {r.evidence.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {r.evidence.map((e) =>
                      e.url ? (
                        <Link
                          key={e.title}
                          href={e.url}
                          className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs text-primary hover:border-primary"
                        >
                          {e.title} <ExternalLink className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span
                          key={e.title}
                          className="rounded-full border px-2.5 py-0.5 text-xs text-muted-foreground"
                        >
                          {e.title}
                        </span>
                      ),
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
