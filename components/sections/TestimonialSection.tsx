import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import { urlFor } from "@/sanity/lib/image";
import { AnimatedTestimonials } from "@/components/ui/animated-testimonials";

const TESTIMONIAL_QUERY =
  defineQuery(`*[_type == "testimonial"] | order(isFeatured desc) {
    _id,
    name,
    role,
    company,
    date,
    avatar,
    content,
    rating,
    companyLogo,
    linkdinUrl
}`);

interface Testimonial {
  _id: string;
  name: string | null;
  role?: string | null;
  company?: string | null;
  date?: string | null;
  avatar?: any;
  content: string | null;
  rating?: number | null;
  companyLogo?: any;
  linkdinUrl?: string | null;
}

export async function TestimonialSection() {
  const { data: testimonials } = await sanityFetch({
    query: TESTIMONIAL_QUERY,
  });

  if (!testimonials || testimonials.length === 0) {
    return null;
  }

  const formattedTestimonials = testimonials.map(
    (testimonial: Testimonial) => ({
      quote: testimonial.content || "",
      name: testimonial.name || "Anonymous",
      designation: testimonial.company
        ? `${testimonial.role || ""} at ${testimonial.company}`
        : testimonial.role || "",
      src: testimonial.avatar
        ? urlFor(testimonial.avatar).width(500).height(500).url()
        : "https://mma.prnewswire.com/media/1794711/Cognizant_Logo.jpg?p=facebook",
      companyLogo: testimonial.companyLogo
        ? urlFor(testimonial.companyLogo).width(500).height(500).url()
        : undefined,
      rating: testimonial.rating || 5,
      linkdinUrl: testimonial.linkdinUrl || undefined,
    }),
  );

  return (
    <section
      id="testimonials"
      className="py-20 px-6 bg-muted/20 relative overflow-hidden"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/5 via-background to-background"></div>
      <div className="container mx-auto max-w-6xl relative z-10">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 pb-2">
            Client Testimonials
          </h2>
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto">
            What our clients say about working with me.
          </p>
        </div>
        <AnimatedTestimonials
          testimonials={formattedTestimonials}
          autoplay={true}
        />
      </div>
    </section>
  );
}
