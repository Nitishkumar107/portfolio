import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Link from "next/link";
import { FileText } from "lucide-react";

const PAGE_QUERY = defineQuery(`*[_type == "page"] {
    _id,
    title,
    slug
}`);

interface Page {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
}

export async function PageSection() {
  let pages: Page[] = [];
  try {
    const { data } = await sanityFetch({ query: PAGE_QUERY });
    pages = data;
  } catch (error) {
    console.error("Error fetching pages:", error);
    return null;
  }

  if (!pages || pages.length === 0) {
    return null;
  }

  return (
    <section id="pages" className="py-20 bg-muted/30">
      <div className="container mx-auto px-6">
        <h2 className="text-3xl font-bold mb-8 text-center">Other Pages</h2>

        <div className="flex flex-wrap justify-center gap-6">
          {pages.map((page: Page) => (
            <Link
              key={page._id}
              href={page.slug?.current ? `/${page.slug.current}` : "#"}
              className="flex items-center gap-3 px-6 py-4 bg-background rounded-xl shadow-sm border hover:shadow-md transition-all hover:border-primary/50 group"
            >
              <div className="p-2 bg-primary/10 rounded-lg text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                <FileText className="w-5 h-5" />
              </div>
              <span className="font-bold text-lg">{page.title}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
