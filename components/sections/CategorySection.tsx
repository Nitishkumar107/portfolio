import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { Tag } from "lucide-react";

const CATEGORY_QUERY = defineQuery(`*[_type == "category"] {
    _id,
    title,
    slug
}`);

interface Category {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
}

export async function CategorySection() {
  let categories: Category[] = [];
  try {
    const { data } = await sanityFetch({ query: CATEGORY_QUERY });
    categories = data;
  } catch (error) {
    console.error("Error fetching categories:", error);
    return null;
  }

  if (!categories || categories.length === 0) {
    return null;
  }

  return (
    <section id="categories" className="py-20">
      <div className="container mx-auto px-6">
        <h2 className="text-3xl font-bold mb-8 text-center">
          Topics & Categories
        </h2>

        <div className="flex flex-wrap justify-center gap-4">
          {categories.map((category: Category) => (
            <div
              key={category._id}
              className="flex items-center gap-2 px-4 py-2 bg-secondary rounded-full text-secondary-foreground hover:bg-secondary/80 transition-colors cursor-default"
            >
              <Tag className="w-4 h-4" />
              <span className="font-medium">{category.title}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
