import Link from "next/link";
import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { ServiceCards } from "./ServiceCards";

const SERVICES_QUERY =
  defineQuery(`*[_type == "service" && status == "active"] | order(order asc) {
    _id,
    title,
    excerpt,
    description,
    icon,
    category,
    price,
    duration,
    features,
    featured
}`);

interface Service {
  _id: string;
  title: string | null;
  excerpt?: string | null;
  description: any;
  icon?: any;
  category?: string | null;
  price?: string | null;
  duration?: string | null;
  features?: string[] | null;
  featured: boolean | null;
}

export async function ServiceSection() {
  let services: Service[] = [];
  try {
    const { data } = await sanityFetch({ query: SERVICES_QUERY });
    services = data;
  } catch (error) {
    console.error("Error fetching services:", error);
    return null;
  }

  if (!services || services.length === 0) {
    return null;
  }

  return (
    <>
      <ServiceCards services={services} />
      <div className="mx-auto -mt-8 mb-16 max-w-3xl px-6 text-center">
        <Link
          href="/architect"
          className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground transition hover:opacity-90"
        >
          Not sure which service fits? Get an instant architecture and estimate
        </Link>
      </div>
    </>
  );
}
