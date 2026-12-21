import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { CertificationCards } from "./CertificationCards";

const CERTIFICATIONS_QUERY =
  defineQuery(`*[_type == "certification"] | order(issueDate desc) {
    _id,
    title,
    issuer,
    issueDate,
    expirationDate,
    credentialId,
    credentialUrl,
    description,
    certificationImage
}`);

interface Certification {
  _id: string;
  title: string | null;
  issuer: string | null;
  issueDate: string | null;
  expirationDate?: string | null;
  credentialId?: string | null;
  credentialUrl?: string | null;
  description?: string | null;
  certificationImage?: any;
}

export async function CertificationSection() {
  let certifications: Certification[] = [];
  try {
    const { data } = await sanityFetch({ query: CERTIFICATIONS_QUERY });
    certifications = data;
  } catch (error) {
    console.error("Error fetching certifications:", error);
    return null;
  }

  if (!certifications || certifications.length === 0) {
    return null;
  }

  return <CertificationCards certifications={certifications} />;
}
