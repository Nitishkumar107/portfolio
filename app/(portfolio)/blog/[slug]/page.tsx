import imageUrlBuilder from "@sanity/image-url";
import Image from "next/image";
import type { SanityImageSource } from "@sanity/image-url/lib/types/types";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PortableText, type SanityDocument } from "next-sanity";
import { client } from "@/sanity/client";

const BLOG_QUERY = `*[_type == "blog" && slug.current == $slug][0] {
  title,
  publishedAt,
  coverImage,
  content,
  author->{name, image},
  categories[]->{title}
}`;

const { projectId, dataset } = client.config();
const urlFor = (source: SanityImageSource) =>
    projectId && dataset
        ? imageUrlBuilder({ projectId, dataset }).image(source)
        : null;

const options = { next: { revalidate: 30 } };

export default async function BlogPostPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const resolvedParams = await params;
    const post = await client.fetch<SanityDocument>(
        BLOG_QUERY,
        resolvedParams,
        options
    );

    if (!post) {
        notFound();
    }

    const postImageUrl = post.coverImage
        ? urlFor(post.coverImage)?.width(800).height(400).url()
        : null;

    return (
        <main className="container mx-auto min-h-screen max-w-3xl p-8 flex flex-col gap-8">
            <Link href="/#blog" className="hover:underline text-primary mb-4 block">
                ← Back to all posts
            </Link>

            {postImageUrl && (
                <div className="relative w-full h-[400px] md:h-[500px] rounded-xl overflow-hidden shadow-lg">
                    <Image
                        src={postImageUrl}
                        alt={post.title}
                        fill
                        className="object-cover"
                        priority
                    />
                </div>
            )}

            <header className="space-y-4">
                <h1 className="text-4xl md:text-5xl font-bold leading-tight bg-clip-text text-transparent bg-gradient-to-r from-foreground to-foreground/70">
                    {post.title}
                </h1>

                <div className="flex items-center justify-between text-muted-foreground border-b pb-8">
                    <div className="flex items-center gap-2">
                        {post.author?.name && (
                            <span>By {post.author.name}</span>
                        )}
                        <span>•</span>
                        <time dateTime={post.publishedAt}>
                            {new Date(post.publishedAt).toLocaleDateString("en-US", {
                                year: "numeric",
                                month: "long",
                                day: "numeric",
                            })}
                        </time>
                    </div>

                    {post.categories && (
                        <div className="flex gap-2">
                            {post.categories.map((cat: any) => (
                                <span key={cat.title} className="text-xs font-medium px-2 py-1 bg-secondary rounded-full">
                                    {cat.title}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </header>

            <article className="prose prose-lg dark:prose-invert max-w-none">
                {Array.isArray(post.content) && <PortableText value={post.content} />}
            </article>
        </main>
    );
}
