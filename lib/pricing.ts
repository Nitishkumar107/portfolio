/**
 * Deterministic project estimates for the AI architect.
 *
 * price = base(service) × complexity × data volume × integrations × deployment, shown as ±20%.
 * The base is the lower bound of the service's published "Price" in Sanity (e.g. "5K - 25K USD"),
 * so estimates never contradict the services section. The LLM only picks the inputs.
 */

export type Complexity = "low" | "medium" | "high";
export type DataVolume = "small" | "medium" | "large";
export type Deployment = "cloud" | "on-prem" | "hybrid";

const COMPLEXITY: Record<Complexity, number> = {
  low: 1.0,
  medium: 1.6,
  high: 2.5,
};
const DATA_VOLUME: Record<DataVolume, number> = {
  small: 1.0,
  medium: 1.3,
  large: 1.8,
};
const DEPLOYMENT: Record<Deployment, number> = {
  cloud: 1.0,
  hybrid: 1.2,
  "on-prem": 1.4,
};
const PER_INTEGRATION = 0.15;
const MAX_INTEGRATIONS = 6;
const FALLBACK_RANGE = { min: 5000, max: 25000 };

/** "5k - 25K USD" -> { min: 5000, max: 25000 }; null if it doesn't look like a range. */
export function parsePriceRange(
  price?: string | null,
): { min: number; max: number } | null {
  const m = price?.match(
    /(\d+(?:\.\d+)?)\s*(k)?\s*[-–to]+\s*(\d+(?:\.\d+)?)\s*(k)?/i,
  );
  if (!m) return null;
  const toNumber = (n: string, k?: string) => Number(n) * (k ? 1000 : 1);
  const min = toNumber(m[1], m[2] ?? m[4]); // "5-25K" means 5K-25K
  const max = toNumber(m[3], m[4]);
  return min > 0 && max >= min ? { min, max } : null;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export type Estimate = {
  low: number;
  high: number;
  currency: "USD";
  /** true when the estimate goes beyond the service's published range */
  custom: boolean;
  factors: { label: string; value: string }[];
};

export function estimateProject(input: {
  servicePrice?: string | null;
  complexity: Complexity;
  dataVolume: DataVolume;
  integrations: number;
  deployment: Deployment;
}): Estimate {
  const range = parsePriceRange(input.servicePrice) ?? FALLBACK_RANGE;
  const n = Math.max(0, Math.min(MAX_INTEGRATIONS, input.integrations));
  const integrationFactor = 1 + PER_INTEGRATION * n;
  const mid =
    range.min *
    COMPLEXITY[input.complexity] *
    DATA_VOLUME[input.dataVolume] *
    integrationFactor *
    DEPLOYMENT[input.deployment];
  const low = Math.max(range.min, roundTo(mid * 0.8, 500));
  const high = Math.max(low + 500, roundTo(mid * 1.2, 500));
  return {
    low,
    high,
    currency: "USD",
    custom: high > range.max,
    factors: [
      { label: "Package base", value: `$${range.min.toLocaleString("en-US")}` },
      {
        label: "Complexity",
        value: `${input.complexity} (×${COMPLEXITY[input.complexity]})`,
      },
      {
        label: "Data volume",
        value: `${input.dataVolume} (×${DATA_VOLUME[input.dataVolume]})`,
      },
      {
        label: "Integrations",
        value: `${n} (×${integrationFactor.toFixed(2)})`,
      },
      {
        label: "Deployment",
        value: `${input.deployment} (×${DEPLOYMENT[input.deployment]})`,
      },
    ],
  };
}

/** Monthly active users bands offered in the intake form -> a representative number. */
export const USER_BANDS: Record<string, number> = {
  "Under 100": 50,
  "100-1,000": 500,
  "1,000-10,000": 5000,
  "10,000+": 20000,
};

// Stated assumptions, shown next to every ROI figure.
const QUERIES_PER_USER_MONTH = 40;
const TOKENS_PER_QUERY = 3000; // prompt with retrieved context + answer
const CLOUD_USD_PER_M_TOKENS = 5; // blended input/output price of a frontier API
const SERVER_USD = 4500; // one 48 GB-class GPU workstation
const SERVER_UPKEEP_USD_MONTH = 80; // power, cooling, maintenance

export type Roi = {
  queriesPerMonth: number;
  cloudMonthly: number;
  onPremUpkeep: number;
  serverCost: number;
  /** months until the server pays for itself; null when cloud stays cheaper */
  paybackMonths: number | null;
  assumptions: string[];
};

export function onPremRoi(usersBand?: string): Roi | null {
  const users = usersBand ? USER_BANDS[usersBand] : undefined;
  if (!users) return null;
  const queries = users * QUERIES_PER_USER_MONTH;
  const cloudMonthly = Math.round(
    (queries * TOKENS_PER_QUERY * CLOUD_USD_PER_M_TOKENS) / 1_000_000,
  );
  const saving = cloudMonthly - SERVER_UPKEEP_USD_MONTH;
  return {
    queriesPerMonth: queries,
    cloudMonthly,
    onPremUpkeep: SERVER_UPKEEP_USD_MONTH,
    serverCost: SERVER_USD,
    paybackMonths: saving > 0 ? Math.ceil(SERVER_USD / saving) : null,
    assumptions: [
      `${QUERIES_PER_USER_MONTH} questions per user per month`,
      `${TOKENS_PER_QUERY.toLocaleString("en-US")} tokens per question (context + answer)`,
      `$${CLOUD_USD_PER_M_TOKENS} per million tokens for a frontier cloud API`,
      `$${SERVER_USD.toLocaleString("en-US")} GPU server, $${SERVER_UPKEEP_USD_MONTH}/month upkeep`,
    ],
  };
}
