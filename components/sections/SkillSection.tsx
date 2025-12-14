import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { SkillCharts } from "./SkillCharts";

const SKILLS_QUERY = defineQuery(`*[_type == "skill"] | order(percentage desc) {
    _id,
    name,
    category,
    percentage,
    yearOfExperience,
    "icon": icon.asset->url
}`);

interface Skill {
  _id: string;
  name: string | null;
  category: string | null;
  percentage?: number | null;
  yearOfExperience?: number | null;
  icon?: string | null;
}

export async function SkillSection() {
  let skills: Skill[] = [];
  try {
    const { data } = await sanityFetch({ query: SKILLS_QUERY });
    skills = data;
  } catch (error) {
    console.error("Error fetching skills:", error);
    return null;
  }

  if (!skills || skills.length === 0) {
    return null;
  }

  return <SkillCharts skills={skills} />;
}
