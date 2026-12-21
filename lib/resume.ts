import { skillDepth } from "@/lib/experience";
import { client } from "@/sanity/lib/client";

// Everything on the resume comes from Sanity, so publishing a new job or project
// updates the PDF automatically.
const RESUME_QUERY = `{
  "profile": *[_id == "singleton-profile"][0]{
    firstName, lastName, headLine, shortBio, email, phone, Location, socialLinks
  },
  "experiences": *[_type == "experience"] | order(coalesce(current, false) desc, startDate desc){
    _id, company, position, location, startDate, endDate, current,
    "description": pt::text(description),
    responsibilities, achievements
  },
  "projects": *[_type == "project" && (!defined(visibility) || visibility == "public")]
    | order(featured desc, order asc, _createdAt desc)[0...6]{
      _id, title, tagline, confidential, client,
      "company": company->company,
      results[]{ metric, value }
    },
  "skills": *[_type == "skill"]{
    name, category, percentage,
    "experiences": *[_type == "experience" && references(^._id)]{ startDate, endDate, current },
    "projectCount": count(*[_type == "project" && references(^._id)])
  },
  "education": *[_type == "education"] | order(endDate desc){
    institution, degree, fieldOfStudy, startDate, endDate, current, grade
  },
  "certifications": *[_type == "certification"] | order(issueDate desc){
    title, issuer, issueDate
  }
}`;

type Range = {
  startDate?: string | null;
  endDate?: string | null;
  current?: boolean | null;
};

type RawResume = {
  profile: {
    firstName?: string;
    lastName?: string;
    headLine?: string;
    shortBio?: string;
    email?: string;
    phone?: string;
    Location?: string;
    socialLinks?: Record<string, string | undefined>;
  } | null;
  experiences: (Range & {
    _id: string;
    company?: string;
    position?: string;
    location?: string;
    description?: string;
    responsibilities?: string[];
    achievements?: string[];
  })[];
  projects: {
    _id: string;
    title?: string;
    tagline?: string;
    confidential?: boolean;
    client?: string;
    company?: string;
    results?: { metric?: string; value?: string }[];
  }[];
  skills: {
    name?: string;
    category?: string;
    percentage?: number;
    experiences?: Range[];
    projectCount?: number;
  }[];
  education: (Range & {
    institution?: string;
    degree?: string;
    fieldOfStudy?: string;
    grade?: string;
  })[];
  certifications: { title?: string; issuer?: string; issueDate?: string }[];
};

const CATEGORY_LABELS: Record<string, string> = {
  "ai-ml": "AI / LLM",
  backend: "Backend",
  frontend: "Frontend",
  database: "Data",
  devops: "DevOps & Cloud",
  cloud: "DevOps & Cloud",
  automation: "Automation",
  api: "APIs & Integrations",
  security: "Security",
  testing: "Testing",
  mobile: "Mobile",
  desktop: "Desktop",
};

const MAX_SKILLS_PER_GROUP = 8;

export type ResumeData = Awaited<ReturnType<typeof getResumeData>>;

export async function getResumeData() {
  const raw = await client
    .withConfig({ useCdn: false, stega: false })
    .fetch<RawResume>(RESUME_QUERY);

  // Skills: rank by computed depth, group by category, keep the strongest few per group
  const groups = new Map<string, { name: string; score: number }[]>();
  for (const s of raw.skills) {
    if (!s.name) continue;
    const label = CATEGORY_LABELS[s.category ?? ""] ?? "Other";
    const { score } = skillDepth({
      experiences: s.experiences,
      projectCount: s.projectCount,
      percentage: s.percentage,
    });
    groups.set(label, [
      ...(groups.get(label) ?? []),
      { name: s.name.trim(), score },
    ]);
  }
  const skillGroups = [...groups.entries()]
    .map(([label, items]) => ({
      label,
      items: items
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_SKILLS_PER_GROUP)
        .map((i) => i.name),
      weight: items.reduce((sum, i) => sum + i.score, 0),
    }))
    .sort((a, b) => b.weight - a.weight);

  const p = raw.profile ?? {};
  const links = p.socialLinks ?? {};
  return {
    name: [p.firstName, p.lastName].filter(Boolean).join(" ").trim(),
    headline: p.headLine?.trim(),
    summary: p.shortBio?.trim(),
    contact: [p.email, p.phone, p.Location].filter(Boolean) as string[],
    links: [links.website, links.linkedin, links.github].filter(
      Boolean,
    ) as string[],
    experiences: raw.experiences.map((e) => ({
      ...e,
      // Prefer real bullets; stub bullets ("Anomaly Detection") lose to the written description
      bullets:
        [e.achievements, e.responsibilities].find(isSubstantial) ??
        (e.description ? [] : (e.achievements ?? e.responsibilities ?? [])),
    })),
    projects: raw.projects.map((pr) => ({
      ...pr,
      // Never print a confidential client's name
      client: pr.confidential ? undefined : pr.client,
    })),
    skillGroups,
    education: raw.education,
    certifications: raw.certifications,
  };
}

/** A bullet list worth printing: average bullet is a real sentence, not a heading. */
function isSubstantial(items?: string[] | null): items is string[] {
  if (!items?.length) return false;
  const avg = items.reduce((n, i) => n + i.trim().length, 0) / items.length;
  return avg >= 40;
}

/** "Apr 2026 – Present" */
export function formatRange(r: Range) {
  const fmt = (d?: string | null) =>
    d
      ? new Date(d).toLocaleDateString("en-US", {
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : "";
  const end = r.current || !r.endDate ? "Present" : fmt(r.endDate);
  return `${fmt(r.startDate)} – ${end}`;
}
