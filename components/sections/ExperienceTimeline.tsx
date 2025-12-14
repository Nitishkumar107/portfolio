"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import { PortableText } from "next-sanity";
import { Calendar, MapPin, Briefcase } from "lucide-react";

interface Experience {
  _id: string;
  company: string | null;
  position: string | null;
  employmentType?: string | null;
  location?: string | null;
  startDate: string | null;
  endDate?: string | null;
  current?: boolean | null;
  description?: any;
  responsibilities?: string[] | null;
  achievements?: string[] | null;
  technologies?: { _id: string; name: string | null }[] | null;
  companyLogo?: any;
}

interface ExperienceTimelineProps {
  experiences: Experience[];
}

export function ExperienceTimeline({ experiences }: ExperienceTimelineProps) {
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  };

  return (
    <section id="experience" className="py-20 bg-background/50 overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Work Experience
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            My professional journey and the value I've delivered to
            organizations.
          </p>
        </motion.div>

        <div className="relative space-y-12 max-w-5xl mx-auto">
          {/* Vertical line */}
          <div className="absolute left-8 md:left-1/2 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary/20 via-primary/50 to-primary/20 -translate-x-1/2 hidden md:block"></div>

          {experiences.map((exp: Experience, index: number) => (
            <motion.div
              key={exp._id}
              initial={{ opacity: 0, x: index % 2 === 0 ? -50 : 50 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: "-100px" }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
              className={`relative flex flex-col md:flex-row gap-8 ${
                index % 2 === 0 ? "md:flex-row-reverse" : ""
              }`}
            >
              {/* Timeline dot */}
              <div className="absolute left-8 md:left-1/2 w-6 h-6 bg-primary rounded-full border-4 border-background shadow-lg shadow-primary/40 -translate-x-1/2 mt-1.5 hidden md:block z-10"></div>

              {/* Content */}
              <div className="flex-1 md:w-1/2 ml-16 md:ml-0">
                <div className="group bg-card/50 backdrop-blur-sm rounded-2xl p-6 md:p-8 shadow-sm border border-primary/10 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/10 transition-all duration-300">
                  <div className="flex items-start justify-between mb-6 flex-wrap gap-4">
                    <div className="flex items-center gap-4">
                      {exp.companyLogo ? (
                        <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-muted shadow-inner">
                          <Image
                            src={urlFor(exp.companyLogo)
                              .width(100)
                              .height(100)
                              .url()}
                            alt={exp.company || "Company Logo"}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                          <Briefcase className="w-6 h-6" />
                        </div>
                      )}
                      <div>
                        <h3 className="text-xl font-bold group-hover:text-primary transition-colors">
                          {exp.position}
                        </h3>
                        <p className="text-lg font-medium text-muted-foreground">
                          {exp.company}
                        </p>
                      </div>
                    </div>
                    <div className="text-sm text-muted-foreground bg-secondary/50 px-3 py-1 rounded-full border border-secondary">
                      {exp.employmentType}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4 text-sm text-muted-foreground mb-6">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-primary" />
                      <span>
                        {formatDate(exp.startDate || "")} -{" "}
                        {exp.current
                          ? "Present"
                          : formatDate(exp.endDate || "")}
                      </span>
                    </div>
                    {exp.location && (
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-primary" />
                        <span>{exp.location}</span>
                      </div>
                    )}
                  </div>

                  {exp.description && (
                    <div className="prose prose-sm dark:prose-invert mb-6 text-muted-foreground/90">
                      <PortableText value={exp.description} />
                    </div>
                  )}

                  {exp.responsibilities && exp.responsibilities.length > 0 && (
                    <div className="mb-6">
                      <h4 className="text-sm font-semibold mb-3 text-foreground flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                        Key Responsibilities
                      </h4>
                      <ul className="space-y-2">
                        {exp.responsibilities.map((resp, i) => (
                          <li
                            key={i}
                            className="text-sm text-muted-foreground flex items-start gap-2"
                          >
                            <span className="mt-1.5 w-1 h-1 rounded-full bg-primary/50 shrink-0"></span>
                            {resp}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {exp.technologies && exp.technologies.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-4 border-t border-border/50">
                      {exp.technologies.map(
                        (tech) =>
                          tech.name && (
                            <span
                              key={tech._id}
                              className="px-2.5 py-1 bg-primary/5 text-primary text-xs font-medium rounded-md border border-primary/10 hover:bg-primary/10 transition-colors"
                            >
                              {tech.name}
                            </span>
                          ),
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Empty space for the other side of the timeline */}
              <div className="hidden md:block flex-1"></div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
