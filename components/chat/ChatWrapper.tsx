import { sanityFetch } from "@/sanity/lib/live";
import { defineQuery } from "next-sanity";
import Chat from "./Chat";

const CHAT_WRAPPER_PROFILE_QUERY = defineQuery(`*[_id == "singleton-profile"][0]{
    _id,
    _type,
    _createdAt,
    _updatedAt,
    _rev,
    firstName,
    lastName,
    email,
    headLine,
    shortBio,
    phone,
    Location,
    availability,
    socialLinks,
    yearOfExperience,
    skills,
    profileImage,
    
}`);

async function ChatWrapper() {
  const { data } = await sanityFetch({ query: CHAT_WRAPPER_PROFILE_QUERY });
  return (
    <div className="h-full w-full">
      <Chat profile={data} />
    </div>
  );
}

export default ChatWrapper;
