import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { ProjectGrid } from "./ProjectGrid";

// "twin-only" and "hidden" projects feed the AI twin but never render on the site
const PROJECTS_QUERY = defineQuery(`*[_type == "project" && (!defined(visibility) || visibility == "public")] | order(featured desc, order asc, _createdAt desc) {
    _id,
    title,
    slug,
    tagline,
    coverImage,
    technologies[]->{
        _id,
        name
    },
    category,
    liveUrl,
    githubUrl,
    featured
}`);

interface Project {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
  tagline?: string | null;
  coverImage: any;
  technologies?: { _id: string; name: string | null }[] | null;
  category: string | null;
  liveUrl?: string | null;
  githubUrl?: string | null;
  featured: boolean | null;
}

export async function ProjectSection() {
  let projects: Project[] = [];
  try {
    const { data } = await sanityFetch({ query: PROJECTS_QUERY });
    projects = data;
  } catch (error) {
    console.error("Error fetching projects:", error);
    return null;
  }

  if (!projects || projects.length === 0) {
    return null;
  }

  return <ProjectGrid projects={projects} />;
}
