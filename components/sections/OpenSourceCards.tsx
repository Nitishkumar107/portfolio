"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { Github, Star, GitFork } from "lucide-react";

interface OpenSource {
  _id: string;
  title: string | null;
  repoUrl?: string | null;
  description?: string | null;
}

interface OpenSourceCardsProps {
  openSourceProjects: OpenSource[];
}

export function OpenSourceCards({ openSourceProjects }: OpenSourceCardsProps) {
  return (
    <section id="opensource" className="py-20 bg-muted/30 overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 pb-2">
            Open Source
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Contributing to the tools and libraries we all love.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {openSourceProjects.map((project: OpenSource, index: number) => (
            <motion.div
              key={project._id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-background rounded-2xl p-6 shadow-sm border border-primary/10 hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 relative overflow-hidden"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-secondary rounded-lg group-hover:bg-primary/10 transition-colors">
                    <Github className="w-6 h-6 text-foreground group-hover:text-primary transition-colors" />
                  </div>
                  <h3 className="text-lg font-bold group-hover:text-primary transition-colors">
                    {project.title || "Open Source Project"}
                  </h3>
                </div>
                {project.repoUrl && (
                  <Link
                    href={project.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium px-3 py-1 bg-secondary hover:bg-primary hover:text-primary-foreground rounded-full transition-all duration-300"
                  >
                    View Repo
                  </Link>
                )}
              </div>

              {project.description && (
                <p className="text-muted-foreground text-sm leading-relaxed mb-6 h-12 line-clamp-2">
                  {project.description}
                </p>
              )}

              <div className="flex items-center gap-6 text-xs text-muted-foreground pt-4 border-t border-border/50">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full bg-yellow-400"></div>
                  <span>JavaScript</span>
                </div>
                <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                  <Star className="w-3.5 h-3.5" />
                  <span>12</span>
                </div>
                <div className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-default">
                  <GitFork className="w-3.5 h-3.5" />
                  <span>4</span>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
