import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarClock,
  ExternalLink,
  Github,
  Lock,
  PlayCircle,
  User,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { defineQuery, PortableText } from "next-sanity";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { client } from "@/sanity/lib/client";
import { urlFor } from "@/sanity/lib/image";
import { sanityFetch } from "@/sanity/lib/live";

// Only public projects get a page; "twin-only" and "hidden" never render on the site.
const PUBLIC_PROJECT = `_type == "project" && (!defined(visibility) || visibility == "public")`;

const PROJECT_QUERY =
  defineQuery(`*[_type == "project" && slug.current == $slug && (!defined(visibility) || visibility == "public")][0]{
  _id,
  title,
  tagline,
  coverImage,
  category,
  role,
  duration,
  client,
  confidential,
  problem,
  solution,
  results[]{ _key, metric, value, context },
  architecture,
  stackGroups[]{ _key, label, items },
  highlights,
  liveUrl,
  githubUrl,
  demoUrl,
  videoUrl,
  gallery[]{ _key, asset, alt, caption, hotspot, crop },
  technologies[]->{ _id, name },
  company->{ company, position },
  relatedServices[]->{ _id, title, slug },
  "more": *[_type == "project" && (!defined(visibility) || visibility == "public") && slug.current != $slug && defined(slug.current)]
    | order(featured desc, order asc)[0...3]{ _id, title, tagline, "slug": slug.current }
}`);

const PROJECT_META_QUERY =
  defineQuery(`*[_type == "project" && slug.current == $slug && (!defined(visibility) || visibility == "public")][0]{
  title, tagline, coverImage
}`);

type Params = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const slugs = await client
    .withConfig({ stega: false })
    .fetch<string[]>(
      `*[${PUBLIC_PROJECT} && defined(slug.current)].slug.current`,
    );
  return slugs.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await sanityFetch({
    query: PROJECT_META_QUERY,
    params: { slug },
    stega: false,
  });
  if (!data) return {};
  const image = data.coverImage
    ? urlFor(data.coverImage).width(1200).height(630).url()
    : undefined;
  return {
    title: data.title ?? "Project",
    description: data.tagline ?? undefined,
    alternates: { canonical: `/projects/${slug}` },
    openGraph: {
      title: data.title ?? undefined,
      description: data.tagline ?? undefined,
      ...(image && { images: [{ url: image, width: 1200, height: 630 }] }),
    },
  };
}

export default async function ProjectPage({ params }: Params) {
  const { slug } = await params;
  const { data: project } = await sanityFetch({
    query: PROJECT_QUERY,
    params: { slug },
  });
  if (!project) notFound();

  const meta = [
    project.role && { icon: User, label: "Role", value: project.role },
    project.company && {
      icon: Briefcase,
      label: "Built at",
      value: project.company.company,
    },
    project.duration && {
      icon: CalendarClock,
      label: "Duration",
      value: project.duration,
    },
    (project.client || project.confidential) && {
      icon: Lock,
      label: "Client",
      // Confidential projects never show a client name
      value: project.confidential
        ? "Confidential enterprise customer"
        : project.client,
    },
  ].filter(Boolean) as { icon: typeof User; label: string; value: string }[];

  const hasCaseStudy =
    project.problem ||
    (project.solution?.length ?? 0) > 0 ||
    (project.results?.length ?? 0) > 0;

  return (
    <article className="container mx-auto max-w-5xl px-6 py-12 md:py-20">
      <Link
        href="/#projects"
        className="mb-10 inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> All projects
      </Link>

      {/* ---------- Header ---------- */}
      <header className="space-y-6">
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-6xl">
          {project.title}
        </h1>
        {project.tagline && (
          <p className="max-w-3xl text-xl text-muted-foreground md:text-2xl">
            {project.tagline}
          </p>
        )}

        {meta.length > 0 && (
          <dl className="grid grid-cols-2 gap-4 border-y py-6 md:grid-cols-4">
            {meta.map(({ icon: Icon, label, value }) => (
              <div key={label} className="space-y-1">
                <dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Icon className="h-3.5 w-3.5" /> {label}
                </dt>
                <dd className="text-sm font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        )}

        <ProjectLinks project={project} />
      </header>

      {project.coverImage && (
        <div className="relative mt-10 aspect-[16/9] w-full overflow-hidden rounded-2xl border shadow-lg">
          <Image
            src={urlFor(project.coverImage).width(1600).height(900).url()}
            alt={project.coverImage.alt || project.title || "Project cover"}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="object-cover"
          />
        </div>
      )}

      {/* ---------- Results ---------- */}
      {project.results && project.results.length > 0 && (
        <section className="mt-14">
          <h2 className="sr-only">Results</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {project.results.map((r) => (
              <div
                key={r._key}
                className="rounded-2xl border border-primary/15 bg-primary/5 p-6"
              >
                <p className="text-3xl font-bold text-primary">{r.value}</p>
                <p className="mt-2 font-semibold">{r.metric}</p>
                {r.context && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {r.context}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Body + sidebar ---------- */}
      <div className="mt-14 grid grid-cols-1 gap-12 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-14">
          {project.problem && (
            <section>
              <h2 className="mb-4 text-2xl font-bold">The problem</h2>
              <p className="whitespace-pre-line text-lg leading-relaxed text-muted-foreground">
                {project.problem}
              </p>
            </section>
          )}

          {project.solution && project.solution.length > 0 && (
            <section>
              <h2 className="mb-4 text-2xl font-bold">What I built</h2>
              <div className="prose prose-lg max-w-none dark:prose-invert">
                <PortableText value={project.solution} />
              </div>
            </section>
          )}

          {project.architecture && (
            <section id="architecture" className="scroll-mt-24">
              <h2 className="mb-4 text-2xl font-bold">Architecture</h2>
              <div className="rounded-2xl border bg-card p-4 md:p-8">
                <MermaidDiagram chart={project.architecture} />
              </div>
            </section>
          )}

          {project.stackGroups && project.stackGroups.length > 0 && (
            <section>
              <h2 className="mb-4 text-2xl font-bold">Stack</h2>
              <dl className="space-y-4">
                {project.stackGroups.map((g) => (
                  <div
                    key={g._key}
                    className="grid gap-2 md:grid-cols-[160px_1fr]"
                  >
                    <dt className="font-semibold">{g.label}</dt>
                    <dd className="flex flex-wrap gap-2">
                      {(g.items ?? []).map((item) => (
                        <span
                          key={item}
                          className="rounded-md border bg-secondary/50 px-2.5 py-1 text-sm"
                        >
                          {item}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {project.gallery && project.gallery.length > 0 && (
            <section>
              <h2 className="mb-4 text-2xl font-bold">Gallery</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {project.gallery.map((img) => (
                  <figure key={img._key} className="space-y-2">
                    <div className="relative aspect-video overflow-hidden rounded-xl border">
                      <Image
                        src={urlFor(img).width(1000).height(563).url()}
                        alt={img.alt || img.caption || ""}
                        fill
                        sizes="(max-width: 768px) 100vw, 50vw"
                        className="object-cover"
                      />
                    </div>
                    {img.caption && (
                      <figcaption className="text-sm text-muted-foreground">
                        {img.caption}
                      </figcaption>
                    )}
                  </figure>
                ))}
              </div>
            </section>
          )}

          {!hasCaseStudy && (
            <p className="rounded-xl border border-dashed p-6 text-muted-foreground">
              A detailed case study for this project is coming soon. Ask me
              about it directly in the meantime.
            </p>
          )}
        </div>

        {/* ---------- Sidebar ---------- */}
        <aside className="space-y-8 lg:sticky lg:top-24 lg:self-start">
          {project.technologies && project.technologies.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Key skills
              </h2>
              <div className="flex flex-wrap gap-2">
                {project.technologies.map((t) => (
                  <span
                    key={t._id}
                    className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary"
                  >
                    {t.name}
                  </span>
                ))}
              </div>
            </div>
          )}

          {project.highlights && project.highlights.length > 0 && (
            <div>
              <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                How I worked
              </h2>
              <ul className="space-y-2 text-sm">
                {project.highlights.map((h) => (
                  <li key={h} className="flex gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    {h}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 to-purple-500/10 p-6">
            <p className="font-semibold">Need something like this?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              I can build it for your team, on your own infrastructure.
            </p>
            {project.relatedServices && project.relatedServices.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {project.relatedServices.map((s) => (
                  <li key={s._id}>• {s.title}</li>
                ))}
              </ul>
            )}
            <Link
              href="/#contact"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >
              Book a free consultation <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </aside>
      </div>

      {/* ---------- More projects ---------- */}
      {project.more && project.more.length > 0 && (
        <section className="mt-20 border-t pt-12">
          <h2 className="mb-6 text-2xl font-bold">More projects</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {project.more.map((p) => (
              <Link
                key={p._id}
                href={`/projects/${p.slug}`}
                className="group rounded-2xl border p-5 transition-colors hover:border-primary/40 hover:bg-accent"
              >
                <p className="font-semibold group-hover:text-primary">
                  {p.title}
                </p>
                {p.tagline && (
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                    {p.tagline}
                  </p>
                )}
              </Link>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function ProjectLinks({
  project,
}: {
  project: {
    liveUrl?: string | null;
    githubUrl?: string | null;
    demoUrl?: string | null;
    videoUrl?: string | null;
  };
}) {
  const links = [
    project.demoUrl && {
      href: project.demoUrl,
      label: "Try the demo",
      icon: PlayCircle,
    },
    project.liveUrl && {
      href: project.liveUrl,
      label: "Live site",
      icon: ExternalLink,
    },
    project.videoUrl && {
      href: project.videoUrl,
      label: "Watch walkthrough",
      icon: PlayCircle,
    },
    project.githubUrl && {
      href: project.githubUrl,
      label: "Code",
      icon: Github,
    },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Github }[];

  if (links.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3">
      {links.map(({ href, label, icon: Icon }) => (
        <Link
          key={label}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium hover:bg-accent"
        >
          <Icon className="h-4 w-4" /> {label}
        </Link>
      ))}
    </div>
  );
}
