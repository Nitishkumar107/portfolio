import { defineQuery } from "next-sanity";
import PortfolioContent from "@/components/PortfolioContent";
import { getSeoData, SITE_URL } from "@/lib/site";
import { sanityFetch } from "@/sanity/lib/live";

const CURRENT_ROLE_QUERY =
  defineQuery(`*[_type == "experience" && current == true]
  | order(startDate desc)[0]{ company, position }`);

async function PersonJsonLd() {
  const [seo, role] = await Promise.all([
    getSeoData(),
    sanityFetch({ query: CURRENT_ROLE_QUERY })
      .then((r) => r.data)
      .catch(() => null),
  ]);

  const links = (seo.profile?.socialLinks ?? {}) as Record<string, unknown>;
  const sameAs = Object.values(links).filter(
    (v): v is string => typeof v === "string" && v.startsWith("http"),
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: seo.name,
    url: SITE_URL,
    jobTitle: role?.position ?? seo.headline,
    description: seo.description,
    ...(role?.company && {
      worksFor: { "@type": "Organization", name: role.company },
    }),
    ...(seo.profile?.Location && {
      address: {
        "@type": "PostalAddress",
        addressLocality: seo.profile.Location,
      },
    }),
    ...(sameAs.length > 0 && { sameAs }),
  };

  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: Next.js-recommended JSON-LD pattern; "<" is escaped so the payload cannot close the script tag
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export default function Home() {
  return (
    <div className="min-h-screen">
      <PersonJsonLd />
      <PortfolioContent />
    </div>
  );
}
