import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { ContactContent } from "./ContactContent";

const CONTACT_SECTION_QUERY = defineQuery(`*[_type == "contact"][0]{
    email,
    phone,
    address,
    socialLinks
}`);

interface Contact {
  email: string | null;
  phone?: string | null;
  address?: string | null;
  socialLinks?:
  | { platform?: string | null; url?: string | null; _key: string }[]
  | null;
}

export async function ContactSection() {
  let contact: Contact | null = null;
  try {
    const { data } = await sanityFetch({ query: CONTACT_SECTION_QUERY });
    contact = data;
  } catch (error) {
    console.error("Error fetching contact info:", error);
    return null;
  }

  if (!contact) {
    return null;
  }

  return <ContactContent contact={contact} />;
}
