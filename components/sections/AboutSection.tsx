import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { AboutContent } from "./AboutContent";

const ABOUT_QUERY = defineQuery(`*[_id == "singleton-profile"][0]{
    firstName,
    lastName,
    fullBio,
    email,
    phone,
    availability,
    socialLinks,
    yearOfExperience,
    location,
    profileImage,
    stats[]{
        label,
        value
    }
}`);

export async function AboutSection() {
  let profile = null;
  try {
    const { data } = await sanityFetch({ query: ABOUT_QUERY });
    profile = data;
  } catch (error) {
    console.error("Error fetching about profile:", error);
    return null;
  }

  if (!profile) {
    return null;
  }

  return <AboutContent profile={profile} />;
}
