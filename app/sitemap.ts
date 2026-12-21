import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";
import { client } from "@/sanity/lib/client";

export const revalidate = 3600;

const BLOG_SLUGS_QUERY = `*[_type == "blog" && defined(slug.current)]{
  "slug": slug.current,
  "updatedAt": _updatedAt
}`;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const home: MetadataRoute.Sitemap[number] = {
    url: SITE_URL,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: 1,
  };

  try {
    const posts = await client
      .withConfig({ stega: false })
      .fetch<{ slug: string; updatedAt: string }[]>(BLOG_SLUGS_QUERY);
    return [
      home,
      ...posts.map((post) => ({
        url: `${SITE_URL}/blog/${post.slug}`,
        lastModified: new Date(post.updatedAt),
        changeFrequency: "monthly" as const,
        priority: 0.7,
      })),
    ];
  } catch (error) {
    console.error("sitemap: failed to load blog posts:", error);
    return [home];
  }
}
