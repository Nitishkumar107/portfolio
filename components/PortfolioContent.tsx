import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import {
  DEFAULT_SECTION_ORDER,
  isSectionKey,
  SECTION_REGISTRY,
  type SectionKey,
} from "./sections/registry";

const HOME_PAGE_QUERY = defineQuery(`*[_id == "singleton-homePage"][0]{
    sections[]{ section, enabled }
}`);

async function getSectionOrder(): Promise<SectionKey[]> {
  try {
    const { data } = await sanityFetch({ query: HOME_PAGE_QUERY });
    const configured = data?.sections
      ?.filter((s) => s.enabled !== false)
      .map((s) => s.section)
      .filter(isSectionKey);
    return configured && configured.length > 0
      ? configured
      : DEFAULT_SECTION_ORDER;
  } catch (error) {
    console.error("Failed to load homePage layout, using default:", error);
    return DEFAULT_SECTION_ORDER;
  }
}

// The whole portfolio is public. Sign-in is only for the owner dashboard.
async function PortfolioContent() {
  const order = await getSectionOrder();

  return (
    <>
      {order.map((key) => {
        const Section = SECTION_REGISTRY[key];
        return <Section key={key} />;
      })}
    </>
  );
}

export default PortfolioContent;
