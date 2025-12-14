import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { ExperienceTimeline } from "./ExperienceTimeline";

const EXPERIENCE_QUERY =
  defineQuery(`*[_type == "experience"] | order(startDate desc) {
    _id,
    company,
    position,
    employmentType,
    location,
    startDate,
    endDate,
    current,
    description,
    responsibilities,
    achievements,
    technologies[]->{
        _id,
        name
    },
    companyLogo
}`);

interface Experience {
  _id: string;
  company: string | null;
  position: string | null;
  employmentType?: string | null;
  location?: string | null;
  startDate: string | null;
  endDate?: string | null;
  current?: boolean | null;
  description?: any;
  responsibilities?: string[] | null;
  achievements?: string[] | null;
  technologies?: { _id: string; name: string | null }[] | null;
  companyLogo?: any;
}

export async function ExperienceSection() {
  let experiences: Experience[] = [];
  try {
    const { data } = await sanityFetch({ query: EXPERIENCE_QUERY });
    experiences = data;
  } catch (error) {
    console.error("Error fetching experiences:", error);
    return null;
  }

  if (!experiences || experiences.length === 0) {
    return null;
  }

  return <ExperienceTimeline experiences={experiences} />;
}
