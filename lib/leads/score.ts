/** Lead score 0-100 = budget × fit × urgency. Simple and explainable on the dashboard. */

export const BUDGET_BANDS = [
  "Under 5k USD",
  "5-15k USD",
  "15-50k USD",
  "50k+ USD",
  "Not sure yet",
] as const;
export const TIMELINES = [
  "As soon as possible",
  "1-3 months",
  "3-6 months",
  "Just exploring",
] as const;

const BUDGET: Record<string, number> = {
  "Under 5k USD": 0.35,
  "5-15k USD": 0.6,
  "15-50k USD": 0.85,
  "50k+ USD": 1,
  "Not sure yet": 0.5,
};
const URGENCY: Record<string, number> = {
  "As soon as possible": 1,
  "1-3 months": 0.9,
  "3-6 months": 0.7,
  "Just exploring": 0.4,
};

export function leadScore(input: {
  budget?: string;
  timeline?: string;
  scoped: boolean;
}): number {
  const budget = BUDGET[input.budget ?? ""] ?? 0.5;
  const urgency = URGENCY[input.timeline ?? ""] ?? 0.6;
  const fit = input.scoped ? 1 : 0.8; // an AI-architect brief means a concrete, matched need
  return Math.round(budget * urgency * fit * 100);
}
