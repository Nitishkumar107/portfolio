import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { AchievementCards } from "./AchievementCards";

const ACHIEVEMENTS_QUERY =
  defineQuery(`*[_type == "achievement"] | order(achievementDate desc) {
    _id,
    title,
    description,
    achievementDate,
    issuer,
    category,
    achievementImage,
    featured
}`);

interface Achievement {
  _id: string;
  title: string | null;
  description: string | null;
  achievementDate?: string | null;
  issuer?: string | null;
  category?: string | null;
  achievementImage?: any;
  featured?: boolean | null;
}

export async function AchievementSection() {
  let achievements: Achievement[] = [];
  try {
    const { data } = await sanityFetch({ query: ACHIEVEMENTS_QUERY });
    achievements = data;
  } catch (error) {
    console.error("Error fetching achievements:", error);
    return null;
  }

  if (!achievements || achievements.length === 0) {
    return null;
  }

  return <AchievementCards achievements={achievements} />;
}
