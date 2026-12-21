import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { client } from "@/sanity/lib/client";

export const revalidate = 3600;

const SLUGS_QUERY = `{
  "posts": *[_type == "blog" && defined(slug.current)]{ "slug": slug.current, "updatedAt": _updatedAt },
  "projects": *[_type == "project" && defined(slug.current) && (!defined(visibility) || visibility == "public")]{ "slug": slug.current, "updatedAt": _updatedAt }
}`;

type Entry = { slug: string; updatedAt: string };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const home: MetadataRoute.Sitemap[number] = {
    url: SITE_URL,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: 1,
  };

  try {
    const { posts, projects } = await client
      .withConfig({ stega: false })
      .fetch<{ posts: Entry[]; projects: Entry[] }>(SLUGS_QUERY);
    return [
      home,
      {
        url: `${SITE_URL}/architect`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.9,
      },
      {
        url: `${SITE_URL}/lab`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.8,
      },
      {
        url: `${SITE_URL}/lab/agent`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.8,
      },
      {
        url: `${SITE_URL}/lab/vision`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.8,
      },
      {
        url: `${SITE_URL}/lab/test`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.8,
      },
      {
        url: `${SITE_URL}/lab/sql`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.8,
      },
      {
        url: `${SITE_URL}/how-it-works`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.7,
      },
      {
        url: `${SITE_URL}/match`,
        lastModified: new Date(),
        changeFrequency: "monthly",
        priority: 0.8,
      },
      ...projects.map((p) => ({
        url: `${SITE_URL}/projects/${p.slug}`,
        lastModified: new Date(p.updatedAt),
        changeFrequency: "monthly" as const,
        priority: 0.8,
      })),
      ...posts.map((post) => ({
        url: `${SITE_URL}/blog/${post.slug}`,
        lastModified: new Date(post.updatedAt),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    ];
  } catch (error) {
    console.error("sitemap: failed to load slugs:", error);
    return [home];
  }
}
