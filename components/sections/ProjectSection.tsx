import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { type GridProject, ProjectGrid } from "./ProjectGrid";

// "twin-only" and "hidden" projects feed the AI twin but never render on the site
const PROJECTS_QUERY =
  defineQuery(`*[_type == "project" && (!defined(visibility) || visibility == "public")] | order(featured desc, order asc, _createdAt desc) {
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
    featured,
    role,
    duration,
    "company": company->company,
    "client": select(confidential == true => null, client),
    problem,
    "solutionText": pt::text(solution),
    results[]{ _key, metric, value, context },
    stackGroups[]{ _key, label, items },
    highlights,
    architecture
}`);

export async function ProjectSection() {
  let projects: GridProject[] = [];
  try {
    const { data } = await sanityFetch({ query: PROJECTS_QUERY });
    projects = data as GridProject[];
  } catch (error) {
    console.error("Error fetching projects:", error);
    return null;
  }

  if (!projects || projects.length === 0) {
    return null;
  }

  return <ProjectGrid projects={projects} />;
}
