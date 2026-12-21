import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { SpeakingCards } from "./SpeakingCards";

const SPEAKING_QUERY = defineQuery(`*[_type == "speaking"] | order(date desc) {
    _id,
    title,
    event,
    date,
    description
}`);

interface Speaking {
  _id: string;
  title: string | null;
  event?: string | null;
  date?: string | null;
  description?: string | null;
}

export async function SpeakingSection() {
  let speakingList: Speaking[] = [];
  try {
    const { data } = await sanityFetch({ query: SPEAKING_QUERY });
    speakingList = data;
  } catch (error) {
    console.error("Error fetching speaking engagements:", error);
    return null;
  }

  if (!speakingList || speakingList.length === 0) {
    return null;
  }

  return <SpeakingCards speakingList={speakingList} />;
}
