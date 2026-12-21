import { sanityFetch } from "@/sanity/lib/live";
import { FloatingDockClient } from "./FloatingDockClient";
import { defineQuery } from "next-sanity";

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
    { title: "Blog", href: "#blog", icon: "IconArticle" },
    { title: "Contact", href: "#contact", icon: "IconMessage" },
  ];

  const { data: contactData } = await sanityFetch({
    query: FLOATING_DOCK_QUERY,
  });

  function getSocialLink(platform: string) {
    if (contactData?.socialLinks && Array.isArray(contactData.socialLinks)) {

      return contactData.socialLinks.find((link) => link.platform === platform)?.url;
    }
    return undefined;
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
