/**
 * Knowledge pack for the in-browser fallback twin (used when the GPU box is offline).
 *
 * Everything here is sent to the visitor's browser, so it holds ONLY what the site already
 * shows publicly: no aiNotes, no "twin-only" or hidden projects, no confidential client names.
 * Built from Sanity on request and cached, so new content needs no code change.
 */
import { client } from "@/sanity/lib/client";

export type KnowledgeChunk = {
  id: string;
  title: string;
  url: string;
  text: string;
};

export type KnowledgePack = {
  name: string;
  chunks: KnowledgeChunk[];
  /** Every company I have worked at, so "did you work at X?" is answered by code, not the model. */
  employers: string[];
  builtAt: string;
};

const PUBLIC_PROJECT = `_type == "project" && defined(slug.current) && (!defined(visibility) || visibility == "public")`;

const QUERY = `{
  "profile": *[_id == "singleton-profile"][0]{
    firstName, lastName, headLine, shortBio, "fullBio": pt::text(fullBio),
    Location, availability, socialLinks
  },
  "experiences": *[_type == "experience"] | order(startDate desc){
    _id, company, position, employmentType, roleType, location, startDate, endDate, current,
    "description": pt::text(description), responsibilities, achievements,
    "technologies": technologies[]->name,
    "projects": *[${PUBLIC_PROJECT} && company._ref == ^._id]{ title, tagline }
  },
  "projects": *[${PUBLIC_PROJECT}] | order(featured desc, order asc, _createdAt desc){
    _id, title, "slug": slug.current, tagline, role, duration, client, confidential,
    problem, "solution": pt::text(solution), results[]{metric, value, context},
    stackGroups[]{label, items}, highlights, "company": company->company,
    "technologies": technologies[]->name
  },
  "skills": *[_type == "skill"]{ name, category },
  "services": *[_type == "service"]{
    _id, title, "slug": slug.current, excerpt, "description": pt::text(description),
    price, duration, features
  },
  "education": *[_type == "education"] | order(endDate desc){ _id, institution, degree, fieldOfStudy, startDate, endDate, grade },
  "certifications": *[_type == "certification"]{ _id, title, issuer, issueDate },
  "achievements": *[_type == "achievement"]{ _id, title, description, issuer, achievementDate },
  "posts": *[_type == "blog" && defined(slug.current)] | order(_createdAt desc)[0...12]{
    _id, title, "slug": slug.current, excerpt
  }
}`;

type Str = string | null | undefined;
// biome-ignore lint/suspicious/noExplicitAny: GROQ result shapes are checked field by field below
type Raw = Record<string, any>;

const MAX_CHARS = 1200;

const join = (...parts: Str[]) => parts.filter(Boolean).join("\n");
const bullets = (label: string, items?: Str[] | null) => {
  const list = (items ?? []).filter(Boolean);
  return list.length
    ? `${label}:\n${list.map((i) => `- ${i}`).join("\n")}`
    : null;
};
const range = (start: Str, end: Str, current?: boolean | null) =>
  `${(start ?? "").slice(0, 7)} to ${current || !end ? "present" : end.slice(0, 7)}`;

function clean(text: string) {
  return text
    .replace(/\$\\sim\$/g, "~")
    .replace(/\$\\(?:mathbf|textbf|text)\{([^}]*)\}\$/g, "$1")
    .replace(/\\%/g, "%")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split on line boundaries into pieces of at most ~MAX_CHARS. */
function split(text: string): string[] {
  if (text.length <= MAX_CHARS) return [text];
  const pieces: string[] = [];
  let current = "";
  for (const para of text.split(/\n(?=\S)/)) {
    if (current && current.length + para.length + 1 > MAX_CHARS) {
      pieces.push(current);
      current = para;
    } else current = current ? `${current}\n${para}` : para;
  }
  if (current) pieces.push(current);
  return pieces;
}

/** Company name plus its initials ("Hewlett-Packard Enterprises (HPE)") so a search for "HPE" finds it.
 * Same rule as the gateway's ingest: 3+ words, hyphens split words, small words skipped. */
const ACRONYM_SKIP = new Set(["of", "and", "the", "for", "&"]);
function company(name: string | undefined): string | undefined {
  if (!name) return name;
  const initials = name
    .split(/[\s-]+/)
    .filter((w) => w && !ACRONYM_SKIP.has(w.toLowerCase()) && /^[a-z]/i.test(w))
    .map((w) => w[0].toUpperCase())
    .join("");
  if (initials.length < 3 || name.toUpperCase().split(/\s+/).includes(initials))
    return name;
  return `${name} (${initials})`;
}

export function buildChunks(data: Raw): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];
  const add = (id: string, title: string, url: string, text: string) => {
    const body = clean(text);
    if (!body) return;
    split(body).forEach((piece, i) => {
      chunks.push({ id: `${id}#${i}`, title, url, text: `${title}\n${piece}` });
    });
  };

  const p = data.profile ?? {};
  const name = [p.firstName, p.lastName].filter(Boolean).join(" ");
  const links = Object.entries(p.socialLinks ?? {}).filter(([, v]) => v);
  add(
    "profile",
    `About ${name}`,
    "/#about",
    join(
      `Name: ${name}`,
      p.headLine && `Headline: ${p.headLine}`,
      p.shortBio,
      p.fullBio,
      p.Location && `Location: ${p.Location}`,
      p.availability && `Availability: ${p.availability}`,
      links.length
        ? `Links: ${links.map(([k, v]) => `${k}: ${v}`).join(", ")}`
        : null,
      "Résumé / CV: yes, a PDF that is always up to date. View it at /resume.pdf or download it at /resume.pdf?download=1",
    ),
  );

  const exps: Raw[] = data.experiences ?? [];
  if (exps.length)
    add(
      "career-timeline",
      "Career timeline (all jobs, newest first)",
      "/#experience",
      exps
        .map(
          (e) =>
            `- ${e.position} at ${company(e.company)}: ${range(e.startDate, e.endDate, e.current)}${e.current ? " (current)" : ""}`,
        )
        .join("\n"),
    );
  for (const e of exps) {
    add(
      e._id,
      `${e.position || "Role"} at ${company(e.company)}`,
      "/#experience",
      join(
        `Dates: ${range(e.startDate, e.endDate, e.current)}${e.current ? " (current role)" : ""}`,
        e.roleType && e.roleType !== "employee"
          ? `Role type: ${e.roleType}`
          : null,
        e.location && `Location: ${e.location}`,
        e.description,
        bullets("Responsibilities", e.responsibilities),
        bullets("Achievements", e.achievements),
        bullets(
          "Projects built in this role",
          (e.projects ?? []).map((pr: Raw) =>
            pr.tagline ? `${pr.title}: ${pr.tagline}` : pr.title,
          ),
        ),
        e.technologies?.length
          ? `Technologies: ${e.technologies.join(", ")}`
          : null,
      ),
    );
  }

  for (const pr of data.projects ?? []) {
    const clientLine = pr.confidential
      ? "Client: confidential (never name it)"
      : pr.client
        ? `Client: ${pr.client}`
        : null;
    add(
      pr._id,
      `Project: ${pr.title}`,
      `/projects/${pr.slug}`,
      join(
        pr.tagline,
        pr.company && `Built at: ${company(pr.company)}`,
        pr.role && `My role: ${pr.role}`,
        clientLine,
        pr.duration && `Duration: ${pr.duration}`,
        pr.problem && `Problem: ${pr.problem}`,
        pr.solution && `What I built:\n${pr.solution}`,
        bullets(
          "Results",
          (pr.results ?? []).map(
            (r: Raw) =>
              `${r.metric}: ${r.value}${r.context ? ` (${r.context})` : ""}`,
          ),
        ),
        bullets("How I worked", pr.highlights),
        pr.stackGroups?.length
          ? `Stack: ${pr.stackGroups.map((g: Raw) => `${g.label}: ${(g.items ?? []).join(", ")}`).join("; ")}`
          : pr.technologies?.length
            ? `Technologies: ${pr.technologies.join(", ")}`
            : null,
      ),
    );
  }

  const byCat = new Map<string, string[]>();
  for (const s of data.skills ?? []) {
    if (!s.name) continue;
    const cat = s.category || "other";
    byCat.set(cat, [...(byCat.get(cat) ?? []), s.name.trim()]);
  }
  if (byCat.size)
    add(
      "skills",
      "Skills",
      "/#skills",
      [...byCat.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([cat, names]) => `${cat}: ${names.sort().join(", ")}`)
        .join("\n"),
    );

  for (const s of data.services ?? [])
    add(
      s._id,
      `Service: ${s.title}`,
      "/#services",
      join(
        s.excerpt,
        s.description,
        s.price != null ? `Price: ${s.price}` : null,
        s.duration && `Duration: ${s.duration}`,
        bullets("Includes", s.features),
      ),
    );

  const edu: Raw[] = data.education ?? [];
  if (edu.length)
    add(
      "education",
      "Education",
      "/#education",
      edu
        .map(
          (e) =>
            `- ${[e.degree, e.fieldOfStudy].filter(Boolean).join(" in ")} at ${e.institution} (${range(e.startDate, e.endDate)})${e.grade ? `, grade ${e.grade}` : ""}`,
        )
        .join("\n"),
    );

  const certs: Raw[] = data.certifications ?? [];
  const wins: Raw[] = data.achievements ?? [];
  if (certs.length || wins.length)
    add(
      "credentials",
      "Certifications and achievements",
      "/#achievements",
      join(
        bullets(
          "Certifications",
          certs.map((c) => `${c.title}${c.issuer ? ` (${c.issuer})` : ""}`),
        ),
        bullets(
          "Achievements",
          wins.map(
            (a) => `${a.title}${a.description ? `: ${a.description}` : ""}`,
          ),
        ),
      ),
    );

  for (const b of data.posts ?? [])
    add(b._id, `Blog post: ${b.title}`, `/blog/${b.slug}`, b.excerpt ?? "");

  return chunks;
}

export async function getKnowledgePack(): Promise<KnowledgePack> {
  const data = await client
    .withConfig({ stega: false, useCdn: true })
    .fetch<Raw>(QUERY, {}, { next: { revalidate: 3600, tags: ["knowledge"] } });
  const p = data.profile ?? {};
  return {
    name: [p.firstName, p.lastName].filter(Boolean).join(" "),
    chunks: buildChunks(data),
    employers: [
      ...new Set(
        (data.experiences ?? [])
          .map((e: Raw) => String(e.company ?? "").trim())
          .filter(Boolean),
      ),
    ] as string[],
    builtAt: new Date().toISOString(),
  };
}
