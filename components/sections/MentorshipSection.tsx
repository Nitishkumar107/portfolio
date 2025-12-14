import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { MentorshipCards } from "./MentorshipCards";

const MENTORSHIP_QUERY = defineQuery(`*[_type == "mentorship"] {
    _id,
    title,
    description,
    link
}`);

interface Mentorship {
  _id: string;
  title: string | null;
  description?: string | null;
  link?: string | null;
}

export async function MentorshipSection() {
  let mentorships: Mentorship[] = [];
  try {
    const { data } = await sanityFetch({ query: MENTORSHIP_QUERY });
    mentorships = data;
  } catch (error) {
    console.error("Error fetching mentorships:", error);
    return null;
  }

  if (!mentorships || mentorships.length === 0) {
    return null;
  }

  return <MentorshipCards mentorships={mentorships} />;
}
