"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import Link from "next/link";
import { Calendar, Clock, ArrowRight, User } from "lucide-react";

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

interface BlogCardsProps {
  posts: BlogPost[];
}

export function BlogCards({ posts }: BlogCardsProps) {
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <section id="blog" className="py-20 bg-muted/30 overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-col md:flex-row justify-between items-center mb-12 gap-4"
        >
          <div className="text-center md:text-left">
            <h2 className="text-4xl font-bold mb-2 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
              Latest Articles
            </h2>
            <p className="text-muted-foreground">
              Thoughts, tutorials, and insights.
            </p>
          </div>
          <Link
            href="/blog"
            className="group flex items-center gap-2 text-primary font-medium hover:underline bg-background/50 px-4 py-2 rounded-full border border-primary/20 hover:bg-primary/10 transition-all"
          >
            View All Posts
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </Link>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {posts.map((post: BlogPost, index: number) => (
            <motion.article
              key={post._id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-background rounded-2xl overflow-hidden border border-primary/10 shadow-sm hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 flex flex-col h-full"
            >
              <Link
                href={post.slug?.current ? `/blog/${post.slug.current}` : "#"}
                className="relative h-52 w-full overflow-hidden block"
              >
                {post.coverImage ? (
                  <Image
                    src={urlFor(post.coverImage).width(600).height(400).url()}
                    alt={post.title || "Blog Post"}
                    fill
                    className="object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                ) : (
                  <div className="w-full h-full bg-muted flex items-center justify-center">
                    <span className="text-muted-foreground">No Image</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>

                {post.categories && post.categories.length > 0 && (
                  <div className="absolute top-4 left-4">
                    <span className="px-3 py-1 bg-background/90 backdrop-blur-md text-xs font-bold rounded-full border border-primary/20 text-primary shadow-sm">
                      {post.categories[0]}
                    </span>
                  </div>
                )}
              </Link>

              <div className="p-6 flex flex-col flex-grow">
                <div className="flex items-center gap-4 text-xs text-muted-foreground mb-4">
                  <div className="flex items-center gap-1.5 bg-secondary/50 px-2 py-1 rounded-md">
                    <Calendar className="w-3.5 h-3.5 text-primary" />
                    <span>{formatDate(post.publishedAt || "")}</span>
                  </div>
                  {post.readTime && (
                    <div className="flex items-center gap-1.5 bg-secondary/50 px-2 py-1 rounded-md">
                      <Clock className="w-3.5 h-3.5 text-primary" />
                      <span>{post.readTime} min read</span>
                    </div>
                  )}
                </div>

                <Link
                  href={post.slug?.current ? `/blog/${post.slug.current}` : "#"}
                  className="block mb-3"
                >
                  <h3 className="text-xl font-bold group-hover:text-primary transition-colors line-clamp-2 leading-tight">
                    {post.title}
                  </h3>
                </Link>

                {post.excerpt && (
                  <p className="text-muted-foreground text-sm mb-6 line-clamp-3 flex-grow leading-relaxed">
                    {post.excerpt}
                  </p>
                )}

                <div className="flex items-center justify-between pt-4 border-t border-border/50 mt-auto">
                  <div className="flex items-center gap-3">
                    {post.authorImage ? (
                      <div className="relative w-8 h-8 rounded-full overflow-hidden ring-2 ring-background shadow-sm">
                        <Image
                          src={urlFor(post.authorImage)
                            .width(50)
                            .height(50)
                            .url()}
                          alt={post.authorName || "Author"}
                          fill
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center ring-2 ring-background">
                        <User className="w-4 h-4 text-primary" />
                      </div>
                    )}
                    <span className="text-sm font-medium text-foreground/80">
                      {post.authorName || "Anonymous"}
                    </span>
                  </div>

                  <Link
                    href={post.slug?.current ? `/blog/${post.slug.current}` : "#"}
                    className="text-primary text-sm font-semibold flex items-center gap-1 group/link"
                  >
                    Read
                    <ArrowRight className="w-3 h-3 group-hover/link:translate-x-1 transition-transform" />
                  </Link>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}
