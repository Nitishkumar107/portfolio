// Values computed from experience/project data, so nothing has to be updated by hand
// when a new job or project is published.

export type DateRange = {
  startDate?: string | null;
  endDate?: string | null;
  current?: boolean | null;
};

const MS_PER_YEAR = 365.25 * 24 * 60 * 60 * 1000;

/** Total years covered by the ranges, counting overlapping periods once. */
export function mergedYears(ranges: DateRange[], now = new Date()): number {
  const intervals = ranges
    .filter((r) => r.startDate)
    .map((r) => {
      const start = new Date(r.startDate as string).getTime();
      const end =
        r.current || !r.endDate ? now.getTime() : new Date(r.endDate).getTime();
      return [start, Math.max(start, end)] as const;
    })
    .filter(([s, e]) => Number.isFinite(s) && Number.isFinite(e))
    .sort((a, b) => a[0] - b[0]);

  let total = 0;
  let curStart: number | null = null;
  let curEnd = 0;
  for (const [s, e] of intervals) {
    if (curStart === null || s > curEnd) {
      if (curStart !== null) total += curEnd - curStart;
      curStart = s;
      curEnd = e;
    } else {
      curEnd = Math.max(curEnd, e);
    }
  }
  if (curStart !== null) total += curEnd - curStart;
  return total / MS_PER_YEAR;
}

/** Whole years for "N+ years of experience" badges, rounded to the nearest year (8.6 shows as 9). */
export function experienceYearsLabel(ranges: DateRange[]): number | null {
  const years = Math.round(mergedYears(ranges));
  return years > 0 ? years : null;
}

export type SkillEvidence = {
  experiences?: DateRange[] | null;
  projectCount?: number | null;
  /** Legacy self-rating, used only when there is no evidence yet */
  percentage?: number | null;
};

/**
 * Skill depth 0–100 from evidence: years used in jobs + number of projects.
 * Saturating curve: ~1 yr ≈ 35, ~3 yrs ≈ 70, 5+ yrs or many projects → 85–95.
 */
export function skillDepth({
  experiences,
  projectCount,
  percentage,
}: SkillEvidence) {
  const years = mergedYears(experiences ?? []);
  const projects = projectCount ?? 0;
  const evidence = years + 0.5 * projects;
  if (evidence === 0) {
    return {
      score: percentage ?? 0,
      years: 0,
      projects: 0,
      source: "self-rated" as const,
    };
  }
  const score = Math.round(100 * (1 - Math.exp(-evidence / 2.5)));
  return {
    score: Math.min(98, Math.max(15, score)),
    years: Math.round(years * 10) / 10,
    projects,
    source: "evidence" as const,
  };
}
