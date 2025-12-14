"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { Heart, ExternalLink, GitPullRequest } from "lucide-react";

interface Contribution {
  _id: string;
  title: string | null;
  description?: string | null;
  link?: string | null;
}

interface ContributionCardsProps {
  contributions: Contribution[];
}

export function ContributionCards({ contributions }: ContributionCardsProps) {
  return (
    <section id="contributions" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 pb-2">
            Community Contributions
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Giving back to the developer ecosystem.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {contributions.map((contribution: Contribution, index: number) => (
            <motion.div
              key={contribution._id}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-card rounded-2xl p-6 shadow-sm border border-primary/10 hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-1 transition-all duration-300 flex flex-col h-full relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-20 h-20 bg-primary/5 rounded-bl-full -mr-5 -mt-5 transition-all group-hover:bg-primary/10"></div>

              <div className="flex items-center gap-4 mb-6 relative z-10">
                <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform duration-300 shadow-inner">
                  <Heart className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold group-hover:text-primary transition-colors">
                  {contribution.title}
                </h3>
              </div>

              {contribution.description && (
                <p className="text-muted-foreground text-sm leading-relaxed mb-6 flex-grow relative z-10">
                  {contribution.description}
                </p>
              )}

              {contribution.link && (
                <Link
                  href={contribution.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-sm font-semibold text-primary hover:underline mt-auto group/link relative z-10"
                >
                  View Contribution
                  <ExternalLink className="w-4 h-4 group-hover/link:translate-x-1 transition-transform" />
                </Link>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
