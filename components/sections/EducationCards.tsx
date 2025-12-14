"use client";

import { motion } from "motion/react";
import { GraduationCap, Calendar, Award } from "lucide-react";

interface Education {
  _id: string;
  institution: string | null;
  degree: string | null;
  fieldOfStudy?: string | null;
  startDate: string | null;
  endDate?: string | null;
  current?: boolean | null;
  grade?: string | null;
  description?: string | null;
}

interface EducationCardsProps {
  educationList: Education[];
}

export function EducationCards({ educationList }: EducationCardsProps) {
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  };

  return (
    <section id="education" className="py-20 bg-muted/30 overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Education
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            My academic background and qualifications.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {educationList.map((edu: Education, index: number) => (
            <motion.div
              key={edu._id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-background rounded-2xl p-8 shadow-sm border border-primary/10 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 flex flex-col h-full relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full -mr-8 -mt-8 transition-all group-hover:bg-primary/10"></div>

              <div className="flex items-start gap-4 mb-6 relative z-10">
                <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform duration-300">
                  <GraduationCap className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-xl font-bold group-hover:text-primary transition-colors">
                    {edu.institution}
                  </h3>
                  <p className="text-lg font-medium text-primary/80">
                    {edu.degree}
                  </p>
                  {edu.fieldOfStudy && (
                    <p className="text-muted-foreground">{edu.fieldOfStudy}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-6 relative z-10">
                <Calendar className="w-4 h-4 text-primary" />
                <span>
                  {formatDate(edu.startDate || "")} -{" "}
                  {edu.current ? "Present" : formatDate(edu.endDate || "")}
                </span>
              </div>

              {edu.grade && (
                <div className="mb-6 inline-block relative z-10">
                  <span className="px-3 py-1 bg-secondary text-secondary-foreground rounded-full text-sm font-medium flex items-center gap-2">
                    <Award className="w-4 h-4" />
                    Grade: {edu.grade}
                  </span>
                </div>
              )}

              {edu.description && (
                <p className="text-muted-foreground mt-auto pt-6 border-t border-border/50 relative z-10">
                  {edu.description}
                </p>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
