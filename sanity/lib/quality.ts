// Content quality checks shown as Studio warnings (they never block publishing).
// Catches the problems found in the old resume: hedged text, buzzwords, missing numbers.

const HEDGES = [
  /\(e\.g\.[^)]*\)/i, // "(e.g., Pinecone or Faiss)"
  /\be\.g\.,?\s/i,
  /\bor similar\b/i,
  /\betc\.?\)?$/i,
  /\bsome kind of\b/i,
];

const BUZZWORDS = [
  "cutting-edge",
  "powerhouse",
  "synergy",
  "game-changer",
  "revolutionize",
  "world-class",
  "unprecedented",
  "next-level",
  "exponential growth",
  "think outside the box",
];

/** Warn about hedged phrasing and buzzwords in free text. */
export function textQuality(text?: string | null): true | string {
  if (!text) return true;
  const issues: string[] = [];
  if (HEDGES.some((re) => re.test(text))) {
    issues.push(
      'hedged wording like "e.g." or "etc.": state exactly what you used',
    );
  }
  const found = BUZZWORDS.filter((w) => text.toLowerCase().includes(w));
  if (found.length) {
    issues.push(
      `buzzwords (${found.join(", ")}): replace with a concrete result`,
    );
  }
  return issues.length ? `Quality: ${issues.join("; ")}` : true;
}

/** Warn when an achievement/result has no number in it. */
export function hasMetric(text?: string | null): true | string {
  if (!text) return true;
  return /\d/.test(text)
    ? true
    : "Quality: add a number (%, time saved, users, records, $/₹) to make this credible";
}

/** Warn when a list of bullets has quality problems; reports the first few. */
export function bulletsQuality(
  items?: (string | null | undefined)[] | null,
  { requireMetric = false } = {},
): true | string {
  if (!items?.length) return true;
  const problems: string[] = [];
  items.forEach((item, i) => {
    const q = textQuality(item);
    if (q !== true) problems.push(`#${i + 1}: ${q.replace("Quality: ", "")}`);
    if (requireMetric && item && !/\d/.test(item)) {
      problems.push(`#${i + 1}: no number`);
    }
    if (item && item.length > 260)
      problems.push(`#${i + 1}: over 260 characters`);
  });
  return problems.length
    ? `Quality: ${problems.slice(0, 4).join(" · ")}${problems.length > 4 ? " …" : ""}`
    : true;
}
