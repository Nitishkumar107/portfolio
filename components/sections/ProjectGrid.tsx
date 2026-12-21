"use client";

import {
  ArrowRight,
  Building2,
  ChevronDown,
  Clock,
  Code2,
  ExternalLink,
  Github,
} from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { urlFor } from "@/sanity/lib/image";

export interface GridProject {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
  tagline?: string | null;
  // biome-ignore lint/suspicious/noExplicitAny: Sanity image object passed straight to urlFor
  coverImage: any;
  technologies?: { _id: string; name: string | null }[] | null;
  category: string | null;
  liveUrl?: string | null;
  githubUrl?: string | null;
  featured: boolean | null;
  role?: string | null;
  duration?: string | null;
  company?: string | null;
  client?: string | null;
  /** Plain text; older documents may still hold an empty legacy value, so check the type */
  problem?: unknown;
  solutionText?: string | null;
  results?:
    | {
        _key: string;
        metric?: string | null;
        value?: string | null;
        context?: string | null;
      }[]
    | null;
  stackGroups?:
    | { _key: string; label?: string | null; items?: string[] | null }[]
    | null;
  highlights?: string[] | null;
  architecture?: string | null;
}

interface ProjectGridProps {
  projects: GridProject[];
}

const text = (v: unknown) =>
  typeof v === "string" && v.trim() ? v.trim() : null;
const TECH_SHOWN = 6;

export function ProjectGrid({ projects }: ProjectGridProps) {
  return (
    <section id="projects" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Featured Projects
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            What each project solved, how it's built, and the tools behind it.
          </p>
        </motion.div>

        {/* items-start: opening one card's details doesn't stretch the others in its row */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-start">
          {projects.map((project, index) => (
            <ProjectCard key={project._id} project={project} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}

function ProjectCard({
  project,
  index,
}: {
  project: GridProject;
  index: number;
}) {
  const [open, setOpen] = useState(false);
  const problem = text(project.problem);
  const solution = text(project.solutionText);
  const results = (project.results ?? []).filter((r) => r.value && r.metric);
  const stack = (project.stackGroups ?? []).filter(
    (g) => g.label && g.items?.length,
  );
  const highlights = (project.highlights ?? []).filter(Boolean);
  const architecture = text(project.architecture);
  const tech = (project.technologies ?? []).filter((t) => t?.name);
  const href = project.slug?.current
    ? `/projects/${project.slug.current}`
    : null;
  const hasDetails = Boolean(
    solution || stack.length || highlights.length || architecture,
  );
  const detailsId = `project-details-${project._id}`;
  const where = [project.company ?? project.client, project.role]
    .filter(Boolean)
    .join(" · ");

  return (
    <motion.article
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: Math.min(index, 6) * 0.08 }}
      className="group bg-card rounded-2xl overflow-hidden border border-primary/10 shadow-sm hover:shadow-2xl hover:shadow-primary/10 transition-all duration-500 flex flex-col"
    >
      <div className="relative h-52 w-full overflow-hidden">
        {project.coverImage ? (
          <Image
            src={urlFor(project.coverImage).width(600).height(400).url()}
            alt={project.title || "Project"}
            fill
            className="object-cover group-hover:scale-110 transition-transform duration-700"
          />
        ) : (
          <div className="w-full h-full bg-muted flex items-center justify-center">
            <Code2 className="w-12 h-12 text-muted-foreground/50" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        {project.category && (
          <div className="absolute top-4 right-4 z-10">
            <span className="px-3 py-1 bg-background/90 backdrop-blur-md text-xs font-bold rounded-full border border-primary/20 shadow-lg text-primary">
              {project.category}
            </span>
          </div>
        )}
      </div>

      <div className="p-6 flex flex-col flex-grow gap-4">
        <div>
          <h3 className="text-2xl font-bold group-hover:text-primary transition-colors">
            {project.title}
          </h3>
          {(where || project.duration) && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {where && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" aria-hidden />
                  {where}
                </span>
              )}
              {project.duration && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" aria-hidden />
                  {project.duration}
                </span>
              )}
            </div>
          )}
        </div>

        {project.tagline && (
          <p className="text-muted-foreground text-sm leading-relaxed">
            {project.tagline}
          </p>
        )}

        {problem && (
          <div className="text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary mb-1">
              Problem
            </p>
            <p className="text-muted-foreground leading-relaxed line-clamp-3">
              {problem}
            </p>
          </div>
        )}

        {results.length > 0 && (
          <ul className="grid grid-cols-2 gap-2">
            {results.slice(0, 2).map((r) => (
              <li
                key={r._key}
                className="rounded-lg border border-primary/15 bg-primary/5 p-2.5"
              >
                <p className="text-sm font-bold text-foreground leading-tight">
                  {r.value}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
                  {r.metric}
                </p>
              </li>
            ))}
          </ul>
        )}

        {tech.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {tech.slice(0, TECH_SHOWN).map((t) => (
              <span
                key={t._id}
                className="px-2.5 py-1 bg-secondary/50 text-secondary-foreground text-xs font-medium rounded-md border border-secondary"
              >
                {t.name}
              </span>
            ))}
            {tech.length > TECH_SHOWN && (
              <span
                className="px-2.5 py-1 bg-secondary/50 text-secondary-foreground text-xs font-medium rounded-md border border-secondary"
                title={tech
                  .slice(TECH_SHOWN)
                  .map((t) => t.name)
                  .join(", ")}
              >
                +{tech.length - TECH_SHOWN}
              </span>
            )}
          </div>
        )}

        {hasDetails && (
          <div>
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              aria-expanded={open}
              aria-controls={detailsId}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors"
            >
              <ChevronDown
                className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`}
                aria-hidden
              />
              {open
                ? "Hide details"
                : "Details: solution, stack & architecture"}
            </button>

            {open && (
              <div id={detailsId} className="mt-4 space-y-5 text-sm">
                {solution && (
                  <section>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-primary mb-1">
                      Solution
                    </h4>
                    <p className="text-muted-foreground leading-relaxed whitespace-pre-line line-clamp-[10]">
                      {solution}
                    </p>
                  </section>
                )}

                {stack.length > 0 && (
                  <section>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-primary mb-2">
                      Stack
                    </h4>
                    <dl className="space-y-1.5">
                      {stack.map((g) => (
                        <div
                          key={g._key}
                          className="grid grid-cols-[6.5rem_1fr] gap-2"
                        >
                          <dt className="font-medium text-foreground">
                            {g.label}
                          </dt>
                          <dd className="text-muted-foreground">
                            {g.items?.join(", ")}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                )}

                {highlights.length > 0 && (
                  <section>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-primary mb-1">
                      How I worked
                    </h4>
                    <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                      {highlights.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </section>
                )}

                {architecture && (
                  <section>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-primary mb-2">
                      Architecture
                    </h4>
                    {/* A card is too narrow to shrink a diagram into: keep it readable and scroll sideways */}
                    <div className="overflow-x-auto rounded-xl border border-border/60 bg-background p-3 [&_svg]:!max-w-none [&_svg]:min-w-[560px] [&>div]:!justify-start">
                      <MermaidDiagram chart={architecture} />
                    </div>
                    {href && (
                      <Link
                        href={`${href}#architecture`}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                      >
                        Open full-size diagram
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden />
                      </Link>
                    )}
                  </section>
                )}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-4 pt-4 border-t border-border/50 mt-auto">
          {project.githubUrl && (
            <Link
              href={project.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors group/link"
            >
              <Github className="w-4 h-4 group-hover/link:scale-110 transition-transform" />
              Code
            </Link>
          )}
          {project.liveUrl && (
            <Link
              href={project.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors group/link"
            >
              <ExternalLink className="w-4 h-4 group-hover/link:scale-110 transition-transform" />
              Live Demo
            </Link>
          )}
          {href && (
            <Link
              href={href}
              className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
            >
              Full case study
              <ArrowRight className="w-4 h-4" aria-hidden />
            </Link>
          )}
        </div>
      </div>
    </motion.article>
  );
}
