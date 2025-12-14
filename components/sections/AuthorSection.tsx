import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import { PortableText } from "next-sanity";

const AUTHOR_QUERY = defineQuery(`*[_type == "author"] {
    _id,
    name,
    bio,
    image
}`);

interface Author {
  _id: string;
  name: string | null;
  bio?: any;
  image?: any;
}

export async function AuthorSection() {
  let authors: Author[] = [];
  try {
    const { data } = await sanityFetch({ query: AUTHOR_QUERY });
    authors = data;
  } catch (error) {
    console.error("Error fetching authors:", error);
    return null;
  }

  if (!authors || authors.length === 0) {
    return null;
  }

  return (
    <section id="authors" className="py-20 bg-muted/30">
      <div className="container mx-auto px-6">
        <h2 className="text-3xl font-bold mb-12 text-center">
          Meet the Author
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 justify-center">
          {authors.map((author: Author) => (
            <div
              key={author._id}
              className="bg-background rounded-xl p-8 shadow-sm border flex flex-col items-center text-center"
            >
              <div className="w-32 h-32 rounded-full overflow-hidden mb-6 border-4 border-background shadow-md">
                {author.image ? (
                  <Image
                    src={urlFor(author.image).width(200).height(200).url()}
                    alt={author.name || "Author"}
                    width={128}
                    height={128}
                    className="object-cover w-full h-full"
                  />
                ) : (
                  <div className="w-full h-full bg-secondary flex items-center justify-center text-2xl font-bold text-secondary-foreground">
                    {(author.name || "A").charAt(0)}
                  </div>
                )}
              </div>

              <h3 className="text-xl font-bold mb-4">{author.name}</h3>

              {author.bio && (
                <div className="text-muted-foreground text-sm prose prose-sm dark:prose-invert">
                  <PortableText value={author.bio} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
