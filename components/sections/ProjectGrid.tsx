"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import Link from "next/link";
import { Github, ExternalLink, Code2 } from "lucide-react";

interface Project {
  _id: string;
  title: string | null;
  slug: { current?: string | null } | null;
  tagline?: string | null;
  coverImage: any;
  technologies?: { _id: string; name: string | null }[] | null;
  category: string | null;
  liveUrl?: string | null;
  githubUrl?: string | null;
  featured: boolean | null;
}

interface ProjectGridProps {
  projects: Project[];
}

export function ProjectGrid({ projects }: ProjectGridProps) {
  return (
    <section id="projects" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Featured Projects
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            A showcase of my technical projects and creative endeavors.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {projects.map((project: Project, index: number) => (
            <motion.div
              key={project._id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-card rounded-2xl overflow-hidden border border-primary/10 shadow-sm hover:shadow-2xl hover:shadow-primary/10 transition-all duration-500 flex flex-col h-full"
            >
              <div className="relative h-56 w-full overflow-hidden">
                {project.coverImage ? (
                  <Image
                    src={urlFor(project.coverImage)
                      .width(600)
                      .height(400)
                      .url()}
                    alt={project.title || "Project"}
                    fill
                    className="object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                ) : (
                  <div className="w-full h-full bg-muted flex items-center justify-center">
                    <Code2 className="w-12 h-12 text-muted-foreground/50" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-background/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>

                <div className="absolute top-4 right-4 z-10">
                  <span className="px-3 py-1 bg-background/90 backdrop-blur-md text-xs font-bold rounded-full border border-primary/20 shadow-lg text-primary">
                    {project.category}
                  </span>
                </div>
              </div>

              <div className="p-6 flex flex-col flex-grow relative">
                <h3 className="text-2xl font-bold mb-3 group-hover:text-primary transition-colors">
                  {project.title}
                </h3>
                {project.tagline && (
                  <p className="text-muted-foreground text-sm mb-6 line-clamp-3 leading-relaxed">
                    {project.tagline}
                  </p>
                )}

                {project.technologies && project.technologies.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-6 mt-auto">
                    {project.technologies.slice(0, 4).map((tech) => (
                      <span
                        key={tech._id}
                        className="px-2.5 py-1 bg-secondary/50 text-secondary-foreground text-xs font-medium rounded-md border border-secondary"
                      >
                        {tech.name}
                      </span>
                    ))}
                    {project.technologies.length > 4 && (
                      <span className="px-2.5 py-1 bg-secondary/50 text-secondary-foreground text-xs font-medium rounded-md border border-secondary">
                        +{project.technologies.length - 4}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-4 pt-4 border-t border-border/50 mt-auto">
                  {project.githubUrl && (
                    <Link
                      href={project.githubUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors group/link"
                    >
                      <Github className="w-4 h-4 group-hover/link:scale-110 transition-transform" />
                      Code
                    </Link>
                  )}
                  {project.liveUrl && (
                    <Link
                      href={project.liveUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors ml-auto group/link"
                    >
                      <ExternalLink className="w-4 h-4 group-hover/link:scale-110 transition-transform" />
                      Live Demo
                    </Link>
                  )}
                </div>
                <Link
                  href={
                    project.slug?.current
                      ? `/projects/${project.slug.current}`
                      : "#"
                  }
                  className="inline-block mt-4 text-primary font-semibold hover:underline"
                >
                  View Project
                </Link>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
