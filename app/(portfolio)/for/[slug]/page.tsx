import {
  ArrowRight,
  CalendarClock,
  FileText,
  Mail,
  Sparkles,
} from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { FitReport } from "@/components/match/FitReport";
import { AskTwinButton } from "@/components/pitch/AskTwinButton";
import { clientIpFrom } from "@/lib/ai/gateway";
import { alertPitchOpen } from "@/lib/leads/notify";
import { isOwner } from "@/lib/leads/owner";
import { hashIp } from "@/lib/leads/store";
import {
  cachedMatch,
  deviceOf,
  generatePitch,
  getPitch,
  recordOpen,
} from "@/lib/pitch";
import { getResumeData } from "@/lib/resume";
import { client } from "@/sanity/lib/client";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pitch = await getPitch((await params).slug);
  return {
    title: pitch ? `For ${pitch.company}` : "Not found",
    // personal links: never indexed, never in the sitemap
    robots: { index: false, follow: false, nocache: true },
  };
}

type ProjectCard = { title: string; tagline?: string; slug: string };

async function projectCards(slugs: string[]): Promise<ProjectCard[]> {
  const query = slugs.length
    ? `*[_type == "project" && slug.current in $slugs && (!defined(visibility) || visibility == "public")]{ title, tagline, "slug": slug.current }`
    : `*[_type == "project" && featured == true && (!defined(visibility) || visibility == "public")] | order(order asc)[0...3]{ title, tagline, "slug": slug.current }`;
  const cards = await client
    .withConfig({ stega: false })
    .fetch<ProjectCard[]>(query, { slugs });
  return slugs.length
    ? slugs
        .map((s) => cards.find((c) => c.slug === s))
        .filter((c): c is ProjectCard => Boolean(c))
    : cards;
}

export default async function PitchPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const pitch = await getPitch(slug);
  if (!pitch) notFound();

  const match = cachedMatch(pitch);
  const [resume, owner, h] = await Promise.all([
    getResumeData(),
    isOwner(),
    headers(),
  ]);
  const projects = await projectCards(
    match?.projects.map((p) => p.url.split("/").pop() ?? "").filter(Boolean) ??
      [],
  );

  // Track the open (not for the owner or previews) and alert on the first open in 30 minutes.
  // Content generation, if needed, also runs after the response so the page never waits on the GPU.
  const request = new Request("http://local", { headers: h });
  after(async () => {
    if (!match) await generatePitch(pitch);
    if (owner || preview) return;
    const device = deviceOf(h.get("user-agent"));
    const isNew = await recordOpen(pitch, {
      device,
      visitor: hashIp(clientIpFrom(request)),
    }).catch(() => false);
    if (isNew && device !== "link preview") {
      await alertPitchOpen(
        {
          company: pitch.company,
          role: pitch.role,
          slug: pitch.slug,
          opens: (pitch.opens?.length ?? 0) + 1,
        },
        device,
      );
    }
  });

  const first = resume.name.split(" ")[0];
  const email = resume.contact.find((c) => c.includes("@"));
  const isJob = pitch.kind === "job";
  const headline = pitch.headline || match?.headline || resume.headline || "";
  const intro = pitch.intro || match?.intro || resume.summary || "";
  const calLink = process.env.NEXT_PUBLIC_CALCOM_LINK;
  const bookUrl = calLink
    ? `${calLink.startsWith("http") ? calLink : `https://cal.com/${calLink.replace(/^\/+/, "")}`}?notes=${encodeURIComponent(`Re: ${pitch.role ?? "your project"} (${pitch.company})`)}`
    : null;

  return (
    <main className="container mx-auto max-w-5xl px-6 py-12 md:py-20">
      {owner && (
        <p className="mb-6 rounded-xl border border-primary/40 bg-primary/5 px-4 py-2 text-sm">
          Owner view: your visits are not tracked. {pitch.opens?.length ?? 0}{" "}
          opens so far.
          {!match &&
            " The tailored content is being generated; reload in about 30 seconds."}
        </p>
      )}
      <header className="space-y-6">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          For {pitch.company}
          {pitch.role ? ` · ${pitch.role}` : ""}
        </p>
        <h1 className="text-4xl font-bold leading-tight tracking-tight md:text-5xl">
          {headline}
        </h1>
        <div className="max-w-3xl space-y-3 text-lg text-muted-foreground">
          <p>
            {pitch.contactName
              ? `Hi ${pitch.contactName},`
              : `Hello ${pitch.company} team,`}
          </p>
          <p>{intro}</p>
          <p className="text-foreground">{first}</p>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          {isJob ? (
            <a
              href={`/for/${pitch.slug}/resume.pdf`}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90"
            >
              <FileText className="h-4 w-4" /> Resume for this role
            </a>
          ) : (
            <Link
              href="/architect"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" /> Get an instant solution design
            </Link>
          )}
          <AskTwinButton
            label={`Ask my AI twin about ${pitch.company}'s needs`}
          />
          {bookUrl && (
            <a
              href={bookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 font-medium hover:border-primary"
            >
              <CalendarClock className="h-4 w-4" /> Book a call
            </a>
          )}
          {email && (
            <a
              href={`mailto:${email}?subject=${encodeURIComponent(`${pitch.role ?? "Project"} at ${pitch.company}`)}`}
              className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 font-medium hover:border-primary"
            >
              <Mail className="h-4 w-4" /> {email}
            </a>
          )}
        </div>
      </header>

      {match && match.requirements.length > 0 && (
        <section className="mt-16 space-y-4">
          <h2 className="text-2xl font-bold">
            {isJob
              ? "Your requirements, one by one"
              : "What you need, and what I have done"}
          </h2>
          <p className="text-muted-foreground">
            Checked against my real roles and projects. Every claim links to
            evidence, and gaps are stated plainly.
          </p>
          <FitReport match={match} />
        </section>
      )}

      {projects.length > 0 && (
        <section className="mt-16 space-y-4">
          <h2 className="text-2xl font-bold">
            {match ? `Most relevant to ${pitch.company}` : "Selected work"}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((p) => (
              <Link
                key={p.slug}
                href={`/projects/${p.slug}`}
                className="group rounded-2xl border p-5 transition hover:border-primary"
              >
                <p className="font-semibold">{p.title}</p>
                {p.tagline && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {p.tagline}
                  </p>
                )}
                <p className="mt-3 inline-flex items-center gap-1 text-sm text-primary">
                  Read the case study{" "}
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-16 rounded-3xl border bg-card/50 p-6 text-center md:p-10">
        <p className="text-lg">
          The rest of my work is on the{" "}
          <Link href="/" className="text-primary hover:underline">
            main site
          </Link>
          , or try the{" "}
          <Link href="/match" className="text-primary hover:underline">
            job fit checker
          </Link>{" "}
          with another role.
        </p>
      </section>
    </main>
  );
}
