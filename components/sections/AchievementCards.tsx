"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import { Trophy, Calendar } from "lucide-react";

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

interface AchievementCardsProps {
  achievements: Achievement[];
}

export function AchievementCards({ achievements }: AchievementCardsProps) {
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  };

  return (
    <section id="achievements" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Achievements & Awards
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Recognition of my dedication and excellence in the field.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {achievements.map((achievement: Achievement, index: number) => (
            <motion.div
              key={achievement._id}
              initial={{ opacity: 0, x: index % 2 === 0 ? -20 : 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="flex gap-6 bg-card/50 backdrop-blur-sm rounded-2xl p-6 shadow-sm border border-primary/10 hover:border-primary/30 hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 group"
            >
              <div className="flex-shrink-0">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary overflow-hidden relative group-hover:scale-110 transition-transform duration-300 shadow-inner">
                  {achievement.achievementImage ? (
                    <Image
                      src={urlFor(achievement.achievementImage)
                        .width(100)
                        .height(100)
                        .url()}
                      alt={achievement.title || "Achievement"}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <Trophy className="w-8 h-8" />
                  )}
                </div>
              </div>

              <div className="flex-grow">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="text-xl font-bold group-hover:text-primary transition-colors">
                    {achievement.title}
                  </h3>
                  {achievement.category && (
                    <span className="px-2.5 py-0.5 bg-secondary text-secondary-foreground text-xs font-medium rounded-full capitalize border border-secondary-foreground/10">
                      {achievement.category}
                    </span>
                  )}
                </div>

                {achievement.issuer && (
                  <p className="text-primary font-medium text-sm mb-3">
                    {achievement.issuer}
                  </p>
                )}

                <p className="text-muted-foreground mb-4 text-sm leading-relaxed">
                  {achievement.description}
                </p>

                <div className="flex items-center gap-2 text-xs text-muted-foreground bg-muted/50 px-3 py-1.5 rounded-md w-fit">
                  <Calendar className="w-3 h-3 text-primary" />
                  <span>{formatDate(achievement.achievementDate || "")}</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
