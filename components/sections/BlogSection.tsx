import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { BlogCards } from "./BlogCards";

const BLOG_QUERY =
  defineQuery(`*[_type == "blog" && status == "published"] | order(publishedAt desc)[0...3] {
    _id,
    title,
    slug,
    excerpt,
    publishedAt,
    coverImage,
    readTime,
    "authorName": author->name,
    "authorImage": author->image,
    "categories": categories[]->title
}`);

interface BlogPost {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
  excerpt?: string | null;
  publishedAt?: string | null;
  coverImage?: any;
  readTime?: number | null;
  authorName?: string | null;
  authorImage?: any;
  categories?: (string | null)[] | null;
}

export async function BlogSection() {
  let posts: BlogPost[] = [];
  try {
    const { data } = await sanityFetch({ query: BLOG_QUERY });
    posts = data;
  } catch (error) {
    console.error("Error fetching blog posts:", error);
    return null;
  }

  if (!posts || posts.length === 0) {
    return null;
  }

  return <BlogCards posts={posts} />;
}
