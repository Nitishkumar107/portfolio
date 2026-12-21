import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { EducationCards } from "./EducationCards";

const EDUCATION_QUERY =
  defineQuery(`*[_type == "education"] | order(startDate desc) {
    _id,
    institution,
    degree,
    fieldOfStudy,
    startDate,
    endDate,
    current,
    grade,
    description
}`);

interface Education {
  _id: string;
  institution: string | null;
  degree: string | null;
  fieldOfStudy?: string | null;
  startDate: string | null;
  endDate?: string | null;
  current?: boolean | null;
  grade?: string | null;
  description?: string | null;
}

export async function EducationSection() {
  let educationList: Education[] = [];
  try {
    const { data } = await sanityFetch({ query: EDUCATION_QUERY });
    educationList = data;
  } catch (error) {
    console.error("Error fetching education:", error);
    return null;
  }

  if (!educationList || educationList.length === 0) {
    return null;
  }

  return <EducationCards educationList={educationList} />;
}
