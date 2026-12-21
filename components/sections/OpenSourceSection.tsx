import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { OpenSourceCards } from "./OpenSourceCards";

const OPEN_SOURCE_QUERY = defineQuery(`*[_type == "openSource"] {
    _id,
    title,
    repoUrl,
    description
}`);

interface OpenSource {
  _id: string;
  title: string | null;
  repoUrl?: string | null;
  description?: string | null;
}

export async function OpenSourceSection() {
  let openSourceProjects: OpenSource[] = [];
  try {
    const { data } = await sanityFetch({ query: OPEN_SOURCE_QUERY });
    openSourceProjects = data;
  } catch (error) {
    console.error("Error fetching open source projects:", error);
    return null;
  }

  if (!openSourceProjects || openSourceProjects.length === 0) {
    return null;
  }

  return <OpenSourceCards openSourceProjects={openSourceProjects} />;
}
