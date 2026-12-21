import type { Metadata } from "next";
import Link from "next/link";
import { SqlLab } from "@/components/lab/SqlLab";
import {
  fetchSqlSchema,
  isGatewayConfigured,
  type SqlSchema,
} from "@/lib/ai/gateway";

export const metadata: Metadata = {
  title: "Ask your database: NL2SQL demo",
  description:
    "Ask a business question in plain English. A local LLM writes the SQL, sqlglot validates it as read-only, and it runs on a sandboxed sample sales database with a chart and a summary.",
  alternates: { canonical: "/lab/sql" },
};

export const revalidate = 3600;

async function loadSchema(): Promise<SqlSchema | null> {
  if (!isGatewayConfigured()) return null;
  try {
    return await fetchSqlSchema();
  } catch {
    return null;
  }
}

const STEPS = [
  ["Guard", "Llama Guard screens the question."],
  ["Write", "Qwen3 14B writes one SQLite query from the schema."],
  [
    "Validate",
    "sqlglot parses it: one statement, SELECT only, allowed tables, LIMIT.",
  ],
  [
    "Sandbox",
    "Read-only connection, SQLite authorizer, 2 s budget. Errors are fed back once for a self-fix.",
  ],
  [
    "Explain",
    "Code computes the facts; the model only phrases them, and any number not in the result is rejected.",
  ],
];

export default async function SqlLabPage() {
  const schema = await loadSchema();
  return (
    <div className="container mx-auto max-w-6xl px-6 py-12 md:py-20">
      <header className="mb-10 space-y-4">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          <Link href="/lab" className="hover:underline">
            Lab
          </Link>{" "}
          · NL2SQL
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          Ask your database
        </h1>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Type a business question. A model on my own GPU writes the SQL, code
          checks that it can only read, and it runs on a sample sales database.
          You see the answer, the chart, the query and every check it passed.
        </p>
      </header>

      {schema ? (
        <SqlLab schema={schema} />
      ) : (
        <p className="rounded-2xl border bg-muted/30 p-6 text-muted-foreground">
          The Lab runs on my home GPU, which is offline right now. Please try
          again later, or{" "}
          <Link href="/architect" className="text-primary hover:underline">
            design your own version
          </Link>{" "}
          with the AI architect.
        </p>
      )}

      <section className="mt-16 space-y-6">
        <h2 className="text-2xl font-semibold tracking-tight">
          How it stays safe
        </h2>
        <ol className="grid gap-4 md:grid-cols-5">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border p-4">
              <p className="text-xs font-medium text-primary">
                {i + 1}. {title}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
        <p className="max-w-3xl text-sm text-muted-foreground">
          In production the same pattern runs against Postgres, Snowflake or SQL
          Server with a read-only role, a semantic layer for business terms, and
          row-level security per user. See{" "}
          <Link href="/how-it-works" className="text-primary hover:underline">
            how this site works
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
