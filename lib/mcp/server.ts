/**
 * Public "Ask Nitish" MCP server: lets recruiters and clients plug this portfolio into
 * Claude, Cursor or any MCP client. Read tools come straight from Sanity (always on);
 * search and job fit use the local AI gateway when it is online.
 *
 * Only public content is exposed: projects marked "twin-only" or hidden never appear.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  fetchContext,
  fetchMatch,
  isGatewayConfigured,
} from "@/lib/ai/gateway";
import { experienceYearsLabel } from "@/lib/experience";
import { alertNewLead } from "@/lib/leads/notify";
import { countRecentLeads, createLead, hashIp } from "@/lib/leads/store";
import { formatRange, getResumeData } from "@/lib/resume";
import { SITE_URL } from "@/lib/site";
import { client } from "@/sanity/lib/client";

const PUBLIC_PROJECT = `_type == "project" && defined(slug.current) && (!defined(visibility) || visibility == "public")`;
const sanity = () => client.withConfig({ stega: false, useCdn: true });
const abs = (url?: string | null) =>
  url ? new URL(url, SITE_URL).toString() : null;

/** Tool results: JSON for the model, as text content plus structured content. */
function result(data: Record<string, unknown>) {
  const clean = prune(data) as Record<string, unknown>;
  return {
    content: [{ type: "text" as const, text: JSON.stringify(clean, null, 2) }],
    structuredContent: clean,
  };
}

/** Drop null/undefined/empty fields so the model reads only real data. */
function prune(value: unknown): unknown {
  if (Array.isArray(value))
    return value.map(prune).filter((v) => v !== undefined);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      const p = prune(v);
      if (p !== undefined && !(Array.isArray(p) && p.length === 0)) out[k] = p;
    }
    return out;
  }
  return value === null || value === "" ? undefined : value;
}
function failure(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

export function createPortfolioMcpServer(clientIp: string) {
  const server = new McpServer(
    {
      name: "ask-nitish",
      title: "Ask Nitish: portfolio",
      version: "1.0.0",
      websiteUrl: SITE_URL,
    },
    {
      instructions:
        "Read-only access to Nitish Kumar's professional portfolio: profile, experience, projects and case studies, plus a job-fit check. Facts come from the portfolio's CMS. Cite the returned URLs. Use request_intro only when the user explicitly asks to get in touch.",
    },
  );

  server.registerTool(
    "get_profile",
    {
      title: "Profile",
      description:
        "Name, headline, summary, years of experience, location, availability, contact and links.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const [resume, extra] = await Promise.all([
        getResumeData(),
        sanity().fetch<{ availability?: string; fullBio?: string }>(
          `*[_id == "singleton-profile"][0]{ availability, "fullBio": pt::text(fullBio) }`,
        ),
      ]);
      const years = experienceYearsLabel(resume.experiences);
      return result({
        name: resume.name,
        headline: resume.headline,
        summary: resume.summary,
        bio: extra?.fullBio || undefined,
        yearsOfExperience: years ?? undefined,
        availability:
          {
            available: "Available for hire",
            open: "Open to opportunities",
            unavailable: "Not looking",
          }[extra?.availability ?? ""] ?? undefined,
        contact: resume.contact,
        links: resume.links,
        resumePdf: `${SITE_URL}/resume.pdf`,
        website: SITE_URL,
        tools: {
          jobFit: `${SITE_URL}/match`,
          solutionArchitect: `${SITE_URL}/architect`,
        },
      });
    },
  );

  server.registerTool(
    "get_experience",
    {
      title: "Work experience",
      description:
        "All roles, newest first, with dates and key responsibilities or achievements.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const { experiences, education, certifications, skillGroups } =
        await getResumeData();
      return result({
        experience: experiences.map((e) => ({
          position: e.position,
          company: e.company,
          location: e.location ?? undefined,
          dates: formatRange(e),
          summary: e.description || undefined,
          highlights: e.bullets,
        })),
        skills: skillGroups.map((g) => ({ group: g.label, items: g.items })),
        education: education.map((ed) => ({
          degree: ed.degree,
          field: ed.fieldOfStudy,
          institution: ed.institution,
          dates: formatRange(ed),
        })),
        certifications: certifications.map((c) => ({
          title: c.title,
          issuer: c.issuer,
        })),
      });
    },
  );

  server.registerTool(
    "list_projects",
    {
      title: "Projects",
      description:
        "All public projects and case studies with a one-line summary and URL.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const projects = await sanity().fetch<
        {
          title: string;
          tagline?: string;
          slug: string;
          category?: string;
          technologies?: string[];
        }[]
      >(
        `*[${PUBLIC_PROJECT}] | order(featured desc, order asc){ title, tagline, category, "slug": slug.current, "technologies": technologies[]->name }`,
      );
      return result({
        projects: projects.map((p) => ({
          ...p,
          url: `${SITE_URL}/projects/${p.slug}`,
        })),
      });
    },
  );

  server.registerTool(
    "get_project",
    {
      title: "Project case study",
      description:
        "Full case study for one project: problem, solution, results, architecture and stack.",
      inputSchema: {
        slug: z
          .string()
          .regex(/^[a-z0-9-]{1,96}$/)
          .describe("project slug from list_projects"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ slug }) => {
      const p = await sanity().fetch<Record<string, unknown> | null>(
        `*[${PUBLIC_PROJECT} && slug.current == $slug][0]{
          title, tagline, role, duration, category, problem,
          "client": select(confidential == true => "Confidential client", client),
          "company": company->company,
          "solution": pt::text(solution),
          results[]{ metric, value, context },
          "stack": stackGroups[]{ label, items },
          "technologies": technologies[]->name,
          highlights, liveUrl, githubUrl, demoUrl
        }`,
        { slug },
      );
      if (!p)
        return failure(
          `No public project with slug "${slug}". Call list_projects for valid slugs.`,
        );
      return result({ ...p, url: `${SITE_URL}/projects/${slug}` });
    },
  );

  server.registerTool(
    "search_portfolio",
    {
      title: "Search the portfolio",
      description:
        "Search experience, projects, skills and blog posts for a topic (e.g. 'on-prem LLM serving', 'RAG evaluation'). Returns matching passages with URLs.",
      inputSchema: { query: z.string().min(2).max(300) },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query }) => {
      if (isGatewayConfigured()) {
        try {
          const ctx = await fetchContext(query, clientIp);
          if (!ctx.safe)
            return failure("That query can't be answered from this portfolio.");
          const hits = ctx.sources
            // twin-only projects have no public page: never expose their notes here
            .filter((s) => s.url || s.doc_type !== "project")
            .map((s) => ({
              title: s.title,
              type: s.doc_type,
              url: abs(s.url),
              text: s.text.slice(0, 700),
            }));
          return result({ query, results: hits });
        } catch {
          // fall through to keyword search
        }
      }
      const q = `*${query
        .replace(/[^\p{L}\p{N}\s-]/gu, " ")
        .trim()
        .split(/\s+/)
        .join("* *")}*`;
      const hits = await sanity().fetch<
        { title: string; type: string; text?: string; slug?: string }[]
      >(
        `*[(${PUBLIC_PROJECT} || _type == "experience") && [title, tagline, position, company, problem, pt::text(solution), pt::text(description)] match $q][0...8]{
          "title": coalesce(title, position + " at " + company), "type": _type,
          "text": coalesce(tagline, problem, pt::text(description)), "slug": slug.current }`,
        { q },
      );
      return result({
        query,
        note: "Keyword search (the AI search is offline).",
        results: hits.map((h) => ({
          title: h.title,
          type: h.type,
          url: h.slug ? `${SITE_URL}/projects/${h.slug}` : null,
          text: h.text?.slice(0, 700),
        })),
      });
    },
  );

  server.registerTool(
    "check_job_fit",
    {
      title: "Check fit for a job",
      description:
        "Compare a job description with Nitish's real experience. Returns each requirement as strong, partial or gap, with evidence links. Runs on a local GPU; takes about 30 seconds.",
      inputSchema: {
        job_description: z.string().min(80).max(8000),
        company: z.string().max(120).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ job_description, company }) => {
      if (!isGatewayConfigured())
        return failure(
          `The fit checker is offline. Try ${SITE_URL}/match later.`,
        );
      try {
        const res = await fetchMatch(
          job_description,
          company ?? "",
          "jd",
          clientIp,
        );
        if (!res.safe)
          return failure("That doesn't look like a job description.");
        const m = res.match;
        return result({
          role: m.role,
          score: m.score,
          summary: m.summary,
          requirements: m.requirements.map((r) => ({
            ...r,
            evidence: r.evidence.map((e) => ({
              title: e.title,
              url: abs(e.url),
            })),
          })),
          relevantProjects: m.projects.map((p) => ({
            title: p.title,
            url: abs(p.url),
          })),
          resumePdf: `${SITE_URL}/resume.pdf`,
        });
      } catch {
        return failure(
          `The fit checker is busy or offline. Try ${SITE_URL}/match in a minute.`,
        );
      }
    },
  );

  server.registerTool(
    "request_intro",
    {
      title: "Request an introduction",
      description:
        "Send Nitish a message (hiring or a project). Only call this when the user explicitly asks to get in touch and has given their name and email.",
      inputSchema: {
        name: z.string().min(2).max(80),
        email: z.string().email().max(120),
        company: z.string().max(100).optional(),
        message: z.string().min(10).max(2000),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async ({ name, email, company, message }) => {
      const ipHash = hashIp(clientIp);
      try {
        if ((await countRecentLeads(ipHash, 60)) >= 3)
          return failure("Too many messages. Please try again later.");
        const lead = {
          name,
          email: email.toLowerCase(),
          company: company || undefined,
          message: `[via MCP] ${message}`,
          source: "mcp" as const,
          score: 50,
          ipHash,
        };
        const id = await createLead(lead);
        await alertNewLead({ _id: id, ...lead });
        return result({
          sent: true,
          note: "Nitish usually replies within one working day.",
        });
      } catch {
        return failure(
          `Could not send the message. Please use the contact form at ${SITE_URL}/#contact.`,
        );
      }
    },
  );

  return server;
}
