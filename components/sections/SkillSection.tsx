import { defineQuery } from "next-sanity";
import { skillDepth } from "@/lib/experience";
import { sanityFetch } from "@/sanity/lib/live";
import { SkillCharts } from "./SkillCharts";

// Skill depth is computed from evidence: the jobs and projects that reference each skill.
const SKILLS_QUERY = defineQuery(`*[_type == "skill"] {
    _id,
    name,
    category,
    percentage,
    "icon": icon.asset->url,
    "experiences": *[_type == "experience" && !(_id in path("drafts.**")) && references(^._id)]{
      startDate, endDate, current
    },
    "projectCount": count(*[_type == "project" && !(_id in path("drafts.**")) && references(^._id)])
}`);

export interface Skill {
  _id: string;
  name: string | null;
  category: string | null;
  icon?: string | null;
  score: number;
  years: number;
  projects: number;
  source: "evidence" | "self-rated";
}

export async function SkillSection() {
  let skills: Skill[] = [];
  try {
    const { data } = await sanityFetch({ query: SKILLS_QUERY });
    skills = data
      .map((s) => ({
        _id: s._id,
        name: s.name,
        category: s.category,
        icon: s.icon,
        ...skillDepth({
          experiences: s.experiences,
          projectCount: s.projectCount,
          percentage: s.percentage,
        }),
      }))
      .sort((a, b) => b.score - a.score);
  } catch (error) {
    console.error("Error fetching skills:", error);
    return null;
  }

  if (!skills || skills.length === 0) {
    return null;
  }

  return <SkillCharts skills={skills} />;
}
