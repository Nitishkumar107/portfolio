import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { FloatingDockClient } from "./FloatingDockClient";

const FLOATING_DOCK_QUERY = defineQuery(`*[_id == "singleton-profile"][0]{
    email,
    phone,
    socialLinks
}`);

export async function FloatingDock() {
  const navItems = [
    { title: "Home", href: "/", icon: "IconHome" },
    { title: "Projects", href: "#projects", icon: "IconCode" },
    { title: "Experience", href: "#experience", icon: "IconBriefcase" },
    // Opens the PDF in a new tab; it's always generated from the latest Sanity content
    {
      title: "Résumé (PDF)",
      href: "/resume.pdf",
      icon: "IconFileCv",
      isExternal: true,
    },
    { title: "Blog", href: "#blog", icon: "IconArticle" },
    { title: "Contact", href: "#contact", icon: "IconMessage" },
  ];

  const { data: contactData } = await sanityFetch({
    query: FLOATING_DOCK_QUERY,
  });

  // profile.socialLinks is an object ({ github, linkedin, twitter, website }), not a list
  function getSocialLink(platform: "github" | "linkedin" | "twitter") {
    const links = contactData?.socialLinks as
      | Record<string, string | null | undefined>
      | null
      | undefined;
    return links?.[platform] ?? undefined;
  }

  const sanitizedContactData = contactData
    ? {
        email: contactData.email ?? undefined,
        phone: contactData.phone ?? undefined,
        socialLinks: contactData.socialLinks
          ? {
              github: getSocialLink("github"),
              linkedin: getSocialLink("linkedin"),
              twitter: getSocialLink("twitter"),
            }
          : undefined,
      }
    : undefined;

  return (
    <FloatingDockClient
      navItems={navItems}
      contactData={sanitizedContactData}
    />
  );
}
