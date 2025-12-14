import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Link from "next/link";

const NAVIGATION_QUERY =
  defineQuery(`*[_type == "navigation" && status == "active"] {
    _id,
    title,
    items[] {
        title,
        url,
        external,
        newTab,
        subItems[] {
            title,
            url
        }
    }
}`);

interface NavigationItem {
  title: string | null;
  url?: string | null;
  external?: boolean | null;
  newTab?: boolean | null;
  subItems?: { title: string | null; url?: string | null }[] | null;
}

interface Navigation {
  _id: string;
  title: string | null;
  items: NavigationItem[] | null;
}

export async function NavigationSection() {
  let navigations: Navigation[] = [];
  try {
    const { data } = await sanityFetch({ query: NAVIGATION_QUERY });
    navigations = data;
  } catch (error) {
    console.error("Error fetching navigation:", error);
    return null;
  }

  if (!navigations || !Array.isArray(navigations) || navigations.length === 0) {
    return null;
  }

  return (
    <section id="navigation-sitemap" className="py-20">
      <div className="container mx-auto px-6">
        <h2 className="text-3xl font-bold mb-8 text-center">Sitemap</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {navigations.map((nav: Navigation) => (
            <div
              key={nav._id}
              className="bg-card rounded-xl p-6 shadow-sm border"
            >
              <h3 className="text-xl font-bold mb-4 border-b pb-2">
                {nav.title}
              </h3>
              <ul className="space-y-2">
                {nav.items?.map((item, idx) => (
                  <li key={idx}>
                    {item.url ? (
                      <Link
                        href={item.url}
                        target={item.newTab ? "_blank" : undefined}
                        rel={item.newTab ? "noopener noreferrer" : undefined}
                        className="text-primary hover:underline font-medium"
                      >
                        {item.title}
                      </Link>
                    ) : (
                      <span className="font-medium">{item.title}</span>
                    )}

                    {item.subItems && item.subItems.length > 0 && (
                      <ul className="ml-4 mt-1 space-y-1 border-l-2 pl-2 text-sm">
                        {item.subItems.map((sub, subIdx) => (
                          <li key={subIdx}>
                            {sub.url ? (
                              <Link
                                href={sub.url}
                                className="text-muted-foreground hover:text-primary"
                              >
                                {sub.title}
                              </Link>
                            ) : (
                              <span className="text-muted-foreground">
                                {sub.title}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
