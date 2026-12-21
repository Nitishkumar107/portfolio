import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Link from "next/link";
import { Share2, ExternalLink } from "lucide-react";

const SOCIAL_MEDIA_QUERY = defineQuery(`*[_type == "socialMedia"] {
    _id,
    platform,
    handle,
    url
}`);

interface SocialMedia {
  _id: string;
  platform?: string | null;
  handle?: string | null;
  url?: string | null;
}

export async function SocialMediaSection() {
  let socialLinks: SocialMedia[] = [];
  try {
    const { data } = await sanityFetch({ query: SOCIAL_MEDIA_QUERY });
    socialLinks = data;
  } catch (error) {
    console.error("Error fetching social media links:", error);
    return null;
  }

  if (!socialLinks || socialLinks.length === 0) {
    return null;
  }

  return (
    <section id="social-media" className="py-20 bg-muted/30">
      <div className="container mx-auto px-6">
        <h2 className="text-3xl font-bold mb-8 text-center">Connect With Me</h2>

        <div className="flex flex-wrap justify-center gap-6">
          {socialLinks.map((social: SocialMedia) => (
            <div key={social._id}>
              {social.url ? (
                <Link
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 px-6 py-4 bg-background rounded-xl shadow-sm border hover:shadow-md transition-all hover:border-primary/50 group"
                >
                  <div className="p-2 bg-primary/10 rounded-lg text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="block font-bold text-lg leading-none mb-1">
                      {social.platform || "Social"}
                    </span>
                    {social.handle && (
                      <span className="text-sm text-muted-foreground">
                        {social.handle}
                      </span>
                    )}
                  </div>
                  <ExternalLink className="w-4 h-4 text-muted-foreground ml-2 group-hover:text-primary transition-colors" />
                </Link>
              ) : (
                <div className="flex items-center gap-3 px-6 py-4 bg-background rounded-xl shadow-sm border opacity-75">
                  <div className="p-2 bg-secondary rounded-lg text-secondary-foreground">
                    <Share2 className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="block font-bold text-lg leading-none mb-1">
                      {social.platform || "Social"}
                    </span>
                    {social.handle && (
                      <span className="text-sm text-muted-foreground">
                        {social.handle}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
