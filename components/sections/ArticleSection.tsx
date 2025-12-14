import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Link from "next/link";
import { Newspaper, Calendar } from "lucide-react";

const ARTICLE_QUERY =
  defineQuery(`*[_type == "article"] | order(publishedAt desc) {
    _id,
    title,
    slug,
    publishedAt
}`);

interface Article {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
  publishedAt?: string | null;
}

export async function ArticleSection() {
  let articles: Article[] = [];
  try {
    const { data } = await sanityFetch({ query: ARTICLE_QUERY });
    articles = data;
  } catch (error) {
    console.error("Error fetching articles:", error);
    return null;
  }

  if (!articles || articles.length === 0) {
    return null;
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <section id="articles" className="py-20">
      <div className="container mx-auto px-6">
        <h2 className="text-3xl font-bold mb-8 text-center">
          Featured Articles
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {articles.map((article: Article) => (
            <Link
              key={article._id}
              href={
                article.slug?.current
                  ? `/articles/${article.slug.current}`
                  : "#"
              }
              className="block bg-card rounded-xl p-6 shadow-sm border hover:shadow-md transition-all group"
            >
              <div className="flex items-start gap-4">
                <div className="p-3 bg-secondary rounded-lg text-secondary-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                  <Newspaper className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-lg mb-2 group-hover:text-primary transition-colors">
                    {article.title}
                  </h3>
                  {article.publishedAt && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Calendar className="w-4 h-4" />
                      <span>{formatDate(article.publishedAt)}</span>
                    </div>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
