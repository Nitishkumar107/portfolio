/**
 * Server-side client for the local AI gateway (ai-server/).
 *
 * The browser never talks to the gateway: Next.js route handlers call it with a
 * shared secret (AI_GATEWAY_KEY) and forward the visitor's IP for rate limiting.
 * Only import this from route handlers / server code.
 */
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

const GATEWAY_URL = (process.env.AI_GATEWAY_URL ?? "").replace(/\/+$/, "");
const GATEWAY_KEY = process.env.AI_GATEWAY_KEY ?? "";

export const isGatewayConfigured = () => Boolean(GATEWAY_URL && GATEWAY_KEY);

export type GatewaySource = {
  id: string;
  doc_id: string;
  doc_type: string;
  title: string;
  url: string | null;
  text: string;
  score: number;
};

export type GatewayContext = {
  safe: boolean;
  categories: string[];
  sources: GatewaySource[];
  /** One per document, numbered like the [n] citations in the system prompt. */
  docs: { n: number; title: string; url: string | null }[];
  /** Persona + rules + numbered notes, built by the gateway. */
  system: string;
};

export type GatewayHealth = {
  status: "online" | "degraded" | "offline";
  models?: Record<string, { name: string; loaded: boolean }>;
  queue?: { active: number; waiting: number };
  voice?: {
    status: "off" | "loading" | "ready" | "unavailable";
    sessions: number;
    max_sessions: number;
  };
};

export class GatewayError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function headers(clientIp: string): Record<string, string> {
  return {
    Authorization: `Bearer ${GATEWAY_KEY}`,
    "X-Client-IP": clientIp,
  };
}

/** Safety check + hybrid retrieval in one round trip (the gateway runs them in parallel). */
export async function fetchContext(
  query: string,
  clientIp: string,
  signal?: AbortSignal,
): Promise<GatewayContext> {
  const res = await fetch(`${GATEWAY_URL}/v1/context`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify({ query, k: 6 }),
    signal: signal ?? AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok)
    throw new GatewayError(`context failed: ${res.status}`, res.status);
  return (await res.json()) as GatewayContext;
}

export async function fetchHealth(): Promise<GatewayHealth> {
  if (!isGatewayConfigured()) return { status: "offline" };
  try {
    const res = await fetch(`${GATEWAY_URL}/health`, {
      signal: AbortSignal.timeout(2_500),
      cache: "no-store",
    });
    if (!res.ok) return { status: "offline" };
    const data = (await res.json()) as GatewayHealth;
    return {
      status: data.status,
      models: data.models,
      queue: data.queue,
      voice: data.voice,
    };
  } catch {
    return { status: "offline" };
  }
}

/** OpenAI-compatible model served by the gateway (it pins the real model and caps tokens). */
export function twinModel(clientIp: string) {
  const provider = createOpenAICompatible({
    name: "local-gateway",
    baseURL: `${GATEWAY_URL}/v1`,
    headers: headers(clientIp),
    includeUsage: true,
  });
  return provider.chatModel("twin");
}

/** Best-effort visitor IP behind Vercel / proxies; only used as a rate-limit key. */
export function clientIpFrom(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

export type ScopeBrief = {
  title: string;
  summary: string;
  service: string;
  complexity: "low" | "medium" | "high";
  data_volume: "small" | "medium" | "large";
  deployment: "cloud" | "on-prem" | "hybrid";
  deployment_reason: string;
  components: string[];
  stack: string[];
  phases: { name: string; weeks: number; deliverables: string[] }[];
  risks: string[];
  questions_for_call: string[];
  relevant_work: { title: string; url: string }[];
};

/** Turn a visitor's intake into a structured solution brief (one local-LLM call, ~15-25 s). */
export async function fetchScope(
  intake: Record<string, string>,
  services: { slug: string; title: string; excerpt?: string | null }[],
  clientIp: string,
): Promise<
  { safe: true; brief: ScopeBrief } | { safe: false; categories: string[] }
> {
  const res = await fetch(`${GATEWAY_URL}/v1/scope`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify({ intake, services }),
    signal: AbortSignal.timeout(150_000),
    cache: "no-store",
  });
  if (!res.ok)
    throw new GatewayError(`scope failed: ${res.status}`, res.status);
  return res.json();
}

export type FitRequirement = {
  requirement: string;
  status: "strong" | "partial" | "gap";
  evidence: { title: string; url: string | null }[];
  note: string;
};

export type FitMatch = {
  role: string;
  requirements: FitRequirement[];
  /** 0-100: strong = 1, partial = 0.5, gap = 0, averaged over requirements */
  score: number;
  summary: string;
  headline: string;
  intro: string;
  projects: { title: string; url: string }[];
};

/** Compare a job description (kind "jd") or a client need (kind "need") with the owner's real experience. */
export async function fetchMatch(
  text: string,
  company: string,
  kind: "jd" | "need",
  clientIp: string,
): Promise<
  { safe: true; match: FitMatch } | { safe: false; categories: string[] }
> {
  const res = await fetch(`${GATEWAY_URL}/v1/match`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify({ text, company, kind }),
    signal: AbortSignal.timeout(170_000),
    cache: "no-store",
  });
  if (!res.ok)
    throw new GatewayError(`match failed: ${res.status}`, res.status);
  return res.json();
}

// ---------- Lab: ask your database (NL2SQL) ----------
export type SqlChart =
  | { type: "none" }
  | {
      type: "bar" | "line" | "pie";
      x: string;
      y: string[];
      /** When set, rows are pivoted into one series per value of this column. */
      series?: string;
    };

export type SqlResult = {
  columns: string[];
  rows: (string | number | null)[][];
  truncated: boolean;
  ms: number;
};

export type SqlAnswer =
  | { safe: false; categories: string[] }
  | { safe: true; answerable: false; reason: string }
  | {
      safe: true;
      answerable: true;
      failed: true;
      repaired: { sql: string; error: string }[];
    }
  | {
      safe: true;
      answerable: true;
      failed?: undefined;
      sql: string;
      explanation: string;
      checks: string[];
      dialects: Record<string, string>;
      result: SqlResult;
      chart: SqlChart;
      insight: string | null;
      repaired: { sql: string; error: string }[];
      total_ms: number;
      /** Set when a sample question was answered by the idle-time warm-up job. */
      precomputed_at?: number;
    };

export type SqlSchema = {
  tables: {
    name: string;
    rows: number;
    columns: { name: string; type: string }[];
  }[];
  ddl: string;
  samples: string[];
  dialects: string[];
};

export async function fetchSqlSchema(): Promise<SqlSchema> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/sql/schema`, {
    headers: headers("server"),
    signal: AbortSignal.timeout(5_000),
    next: { revalidate: 3600 },
  });
  if (!res.ok)
    throw new GatewayError(`sql schema failed: ${res.status}`, res.status);
  return res.json();
}

export async function fetchSqlAnswer(
  question: string,
  clientIp: string,
): Promise<SqlAnswer> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/sql`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
    signal: AbortSignal.timeout(150_000),
    cache: "no-store",
  });
  if (!res.ok) throw new GatewayError(`sql failed: ${res.status}`, res.status);
  return res.json();
}

// ---------- Lab: governed agent ----------
export type AgentDecision = {
  effect: "allow" | "approve" | "deny";
  rule: string;
  reason: string;
  risk: string;
};

export type AgentEvent =
  | { type: "user"; text: string }
  | {
      type: "call";
      call_id: string;
      tool: string;
      args: Record<string, unknown>;
      decision: AgentDecision;
    }
  | {
      type: "result";
      call_id: string;
      tool: string;
      result: Record<string, unknown>;
    }
  | { type: "approval"; call_id: string; approved: boolean }
  | { type: "answer"; text: string };

export type AuditEntry = {
  seq: number;
  ts: number;
  actor: string;
  event: string;
  tool?: string;
  effect?: string;
  rule?: string;
  prev_hash: string;
  hash: string;
  [key: string]: unknown;
};

export type AgentView = {
  safe: true;
  session_id: string;
  transcript: AgentEvent[];
  pending: {
    call: { id: string; tool: string; args: Record<string, unknown> };
    decision: AgentDecision;
  } | null;
  audit: AuditEntry[];
  audit_broken_at: number | null;
  sandbox: {
    refunds: { order_id: number; amount: number }[];
    status_changes: { order_id: number; status: string }[];
    emails: { to: string; subject: string; body: string }[];
  };
  turns_left: number;
};

export type AgentPolicy = {
  policy: string;
  tickets: { id: string; subject: string; text: string }[];
  samples: string[];
  tools: { name: string; description: string; risk: string }[];
};

async function agentPost<T>(
  path: string,
  body: unknown,
  clientIp: string,
): Promise<T> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/agent${path}`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(150_000),
    cache: "no-store",
  });
  if (!res.ok)
    throw new GatewayError(`agent${path} failed: ${res.status}`, res.status);
  return res.json();
}

export async function fetchAgentPolicy(): Promise<AgentPolicy> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/agent/policy`, {
    headers: headers("server"),
    signal: AbortSignal.timeout(5_000),
    next: { revalidate: 3600 },
  });
  if (!res.ok)
    throw new GatewayError(`agent policy failed: ${res.status}`, res.status);
  return res.json();
}

export const agentMessage = (
  sessionId: string | null,
  message: string,
  clientIp: string,
) =>
  agentPost<AgentView | { safe: false; categories: string[] }>(
    "",
    { session_id: sessionId, message },
    clientIp,
  );

export const agentDecide = (
  sessionId: string,
  approve: boolean,
  clientIp: string,
) =>
  agentPost<AgentView>("/decide", { session_id: sessionId, approve }, clientIp);

export const agentVerify = (entries: AuditEntry[], clientIp: string) =>
  agentPost<{ broken_at: number | null }>("/verify", { entries }, clientIp);

// ---------- Lab: self-healing test agent ----------
export type TestStep = {
  n: number;
  action: "goto" | "fill" | "click" | "expect_text";
  intent: string | null;
  selector: string | null;
  status: "pending" | "passed" | "healed" | "bug" | "broken" | "skipped";
  detail: string;
  healed: {
    selector: string;
    old: string;
    why_broken: string;
    element: string;
    reason: string;
    confidence: string;
    checks: string[];
    cached: boolean;
    llm_ms: number;
  } | null;
  expected: string | null;
  actual: string | null;
  shot: string | null;
  ms: number;
};

export type TestEvent =
  | { type: "start"; release: string; heal: boolean; total: number }
  | ({ type: "step" } & TestStep)
  | {
      type: "done";
      version: string;
      release: string;
      heal: boolean;
      steps: TestStep[];
      verdict: {
        status: "passed" | "healed" | "bug" | "broken";
        headline: string;
        detail: string;
      };
      patch: string | null;
      final_shot: string | null;
      llm_calls: number;
      blocked_requests: string[];
      ms: number;
    }
  | { type: "error"; error: "busy" | "failed" };

export type TestInfo = {
  suite: string;
  versions: { id: string; label: string; about: string }[];
  apps: Record<string, string>;
};

export async function fetchTestInfo(): Promise<TestInfo> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/test/info`, {
    headers: headers("server"),
    signal: AbortSignal.timeout(5_000),
    next: { revalidate: 3600 },
  });
  if (!res.ok)
    throw new GatewayError(`test info failed: ${res.status}`, res.status);
  return res.json();
}

/** Starts a run; the response body is the gateway's NDJSON event stream. */
export async function startTestRun(
  version: string,
  heal: boolean,
  clientIp: string,
): Promise<Response> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/test`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify({ version, heal }),
    signal: AbortSignal.timeout(170_000),
    cache: "no-store",
  });
  if (!res.ok || !res.body)
    throw new GatewayError(`test run failed: ${res.status}`, res.status);
  return res;
}

// ---------- Lab: vision (on-demand model swap) ----------
export type SwapState = {
  mode: "standard" | "vision";
  chat_model: string;
  swapping: string | null;
  hold_s: number;
  vision_idle_s: number | null;
  swaps: number;
  last_swap: { to: string; seconds: number; at: number } | null;
  standard: string;
  vision: string;
};

export type VisionInfo = {
  samples: { id: string; title: string; note: string }[];
  max_image_mb: number;
  enabled: boolean;
  swap: SwapState;
};

export type InvoiceLine = {
  description: string;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
};

export type Invoice = {
  vendor: string;
  invoice_number: string | null;
  date: string | null;
  currency: string | null;
  items: InvoiceLine[];
  subtotal: number | null;
  tax_rate_percent: number | null;
  tax: number | null;
  total: number | null;
};

export type InvoiceCheck = {
  id: string;
  label: string;
  ok: boolean | null;
  detail: string;
  field?: string;
  expected?: number;
};

export type VisionEvent =
  | { type: "start"; mode: string; model: string; sample: string | null }
  | {
      type: "swap";
      status: "loading";
      unload: string;
      load: string;
    }
  | { type: "swap"; status: "done"; seconds: number; hold_s: number }
  | { type: "reading" }
  | {
      type: "result";
      invoice: Invoice;
      checks: InvoiceCheck[];
      summary: {
        passed: number;
        failed: number;
        unchecked: number;
        corrected_total?: number;
        difference?: number;
      };
      read_s: number;
      model: string;
    }
  | { type: "error"; error: "busy" | "failed" };

export async function fetchVisionInfo(): Promise<VisionInfo> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/vision/info`, {
    headers: headers("server"),
    signal: AbortSignal.timeout(5_000),
    cache: "no-store",
  });
  if (!res.ok)
    throw new GatewayError(`vision info failed: ${res.status}`, res.status);
  return res.json();
}

export async function fetchVisionSample(id: string): Promise<Response> {
  const res = await fetch(
    `${GATEWAY_URL}/v1/lab/vision/sample/${encodeURIComponent(id)}`,
    {
      headers: headers("server"),
      signal: AbortSignal.timeout(10_000),
      next: { revalidate: 86400 },
    },
  );
  if (!res.ok)
    throw new GatewayError(`vision sample failed: ${res.status}`, res.status);
  return res;
}

/** Starts a read; the response body is the gateway's NDJSON event stream. */
export async function startVisionRun(
  input: { sample: string } | { image: string },
  clientIp: string,
): Promise<Response> {
  const res = await fetch(`${GATEWAY_URL}/v1/lab/vision`, {
    method: "POST",
    headers: { ...headers(clientIp), "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(280_000),
    cache: "no-store",
  });
  if (!res.ok || !res.body)
    throw new GatewayError(`vision run failed: ${res.status}`, res.status);
  return res;
}
