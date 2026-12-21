import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";

// Canonical site URL. Set NEXT_PUBLIC_SITE_URL once you have a custom domain.
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "https://genaiportfolio-cyan.vercel.app")
).replace(/\/$/, "");

const SEO_QUERY = defineQuery(`{
  "profile": *[_id == "singleton-profile"][0]{
    firstName, lastName, headLine, shortBio, email, Location,
    socialLinks, profileImage
  },
  "settings": *[_id == "singleton-siteSettings"][0]{
    siteTitle, siteDescription, siteKeywords
  }
}`);

const FALLBACK_DESCRIPTION =
  "Forward Deployed AI Engineer building private, on-prem GenAI: agents, RAG, NL2SQL and voice, from idea to production.";

/** Shared SEO data for metadata, JSON-LD and OG images. Never throws. */
export async function getSeoData() {
  try {
    const { data } = await sanityFetch({ query: SEO_QUERY });
    const profile = data?.profile;
    const name =
      [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") ||
      "Portfolio";
    const headline = profile?.headLine || "AI Engineer";
    // siteDescription in the CMS is a long essay; meta descriptions should be ~160 chars.
    const description = truncate(
      firstParagraph(data?.settings?.siteDescription) ||
        profile?.shortBio ||
        FALLBACK_DESCRIPTION,
      160,
    );
    return {
      name,
      headline,
      title: `${name} | ${headline}`,
      description,
      keywords: data?.settings?.siteKeywords ?? [],
      profile,
    };
  } catch (error) {
    console.error("getSeoData failed, using fallbacks:", error);
    return {
      name: "Portfolio",
      headline: "AI Engineer",
      title: "Portfolio | AI Engineer",
      description: FALLBACK_DESCRIPTION,
      keywords: [] as string[],
      profile: null,
    };
  }
}

function firstParagraph(text?: string | null) {
  return (
    text
      ?.split(/\n\s*\n/)[0]
      ?.replace(/\s+/g, " ")
      .trim() || ""
  );
}

function truncate(text: string, max: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}
