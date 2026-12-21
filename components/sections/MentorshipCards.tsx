"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { Users, ArrowRight } from "lucide-react";

interface Mentorship {
  _id: string;
  title: string | null;
  description?: string | null;
  link?: string | null;
}

interface MentorshipCardsProps {
  mentorships: Mentorship[];
}

export function MentorshipCards({ mentorships }: MentorshipCardsProps) {
  return (
    <section id="mentorship" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 pb-2">
            Mentorship
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Guiding the next generation of developers.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {mentorships.map((program: Mentorship, index: number) => (
            <motion.div
              key={program._id}
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-card rounded-2xl p-8 shadow-sm border border-primary/10 hover:shadow-2xl hover:shadow-primary/10 transition-all duration-300 flex flex-col h-full text-center relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>

              <div className="mx-auto p-4 bg-primary/10 rounded-full text-primary mb-6 relative z-10 group-hover:scale-110 transition-transform duration-300 shadow-inner">
                <Users className="w-8 h-8" />
              </div>

              <h3 className="text-2xl font-bold mb-4 relative z-10 group-hover:text-primary transition-colors">
                {program.title || "Mentorship Program"}
              </h3>

              {program.description && (
                <p className="text-muted-foreground leading-relaxed mb-8 flex-grow relative z-10">
                  {program.description}
                </p>
              )}

              {program.link && (
                <Link
                  href={program.link}
                  target={program.link.startsWith("#") ? undefined : "_blank"}
                  rel={
                    program.link.startsWith("#")
                      ? undefined
                      : "noopener noreferrer"
                  }
                  className="relative z-10 inline-flex items-center justify-center gap-2 px-8 py-3 bg-primary text-primary-foreground rounded-full font-semibold hover:bg-primary/90 hover:scale-105 transition-all duration-300 shadow-lg shadow-primary/20"
                  onClick={(e) => {
                    if (program.link?.startsWith("#")) {
                      e.preventDefault();
                      const element = document.querySelector(program.link);
                      if (element) {
                        element.scrollIntoView({ behavior: "smooth" });
                      }
                    }
                  }}
                >
                  Apply Now
                  <ArrowRight className="w-4 h-4" />
                </Link>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
