import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { ContributionCards } from "./ContributionCards";

const CONTRIBUTION_QUERY = defineQuery(`*[_type == "contribution"] {
    _id,
    title,
    description,
    link
}`);

interface Contribution {
  _id: string;
  title: string | null;
  description?: string | null;
  link?: string | null;
}

export async function ContributionSection() {
  let contributions: Contribution[] = [];
  try {
    const { data } = await sanityFetch({ query: CONTRIBUTION_QUERY });
    contributions = data;
  } catch (error) {
    console.error("Error fetching contributions:", error);
    return null;
  }

  if (!contributions || contributions.length === 0) {
    return null;
  }

  return <ContributionCards contributions={contributions} />;
}
