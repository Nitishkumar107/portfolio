"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import { PortableText } from "next-sanity";

interface Stat {
  label: string;
  value: string;
}

interface Profile {
  firstName: string | null;
  lastName: string | null;
  fullBio: any;
  email?: string | null;
  phone?: string | null;
  availability?: string | null;
  socialLinks?: any;
  yearOfExperience?: number | null;
  location?: string | null;
  profileImage?: any;
  stats?: Stat[] | null;
}

interface AboutContentProps {
  profile: Profile;
}

export function AboutContent({ profile }: AboutContentProps) {
  return (
    <section id="about" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-col items-center mb-12"
        >
          <h2 className="text-4xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            About Me
          </h2>
          <p className="text-lg text-muted-foreground">Get to know me better</p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-12 items-start">
          {/* Profile Image Column */}
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="md:col-span-5 lg:col-span-4 flex justify-center md:justify-start"
          >
            {profile.profileImage && (
              <div className="relative w-64 h-64 md:w-full md:aspect-square rounded-2xl overflow-hidden border-4 border-primary/20 shadow-xl group">
                <Image
                  src={urlFor(profile.profileImage)
                    .width(800)
                    .height(800)
                    .url()}
                  alt={`${profile.firstName} ${profile.lastName}`}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
              </div>
            )}
          </motion.div>

          {/* Bio Content Column */}
          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="md:col-span-7 lg:col-span-8"
          >
            <div className="prose prose-lg dark:prose-invert max-w-none">
              <PortableText
                value={profile.fullBio}
                components={{
                  block: {
                    normal: ({ children }) => (
                      <p className="text-muted-foreground mb-6 leading-relaxed">
                        {children}
                      </p>
                    ),
                    h1: ({ children }) => (
                      <h1 className="text-3xl font-bold mb-6 text-foreground">
                        {children}
                      </h1>
                    ),
                    h2: ({ children }) => (
                      <h2 className="text-2xl font-bold mb-4 text-foreground">
                        {children}
                      </h2>
                    ),
                    h3: ({ children }) => (
                      <h3 className="text-xl font-bold mb-4 text-foreground">
                        {children}
                      </h3>
                    ),
                    blockquote: ({ children }) => (
                      <blockquote className="border-l-4 border-primary pl-4 italic my-6 text-muted-foreground bg-muted/30 p-4 rounded-r-lg">
                        {children}
                      </blockquote>
                    ),
                  },
                  marks: {
                    strong: ({ children }) => (
                      <strong className="font-bold text-foreground">
                        {children}
                      </strong>
                    ),
                    em: ({ children }) => (
                      <em className="italic text-foreground">{children}</em>
                    ),
                    link: ({ children, value }) => {
                      const href = value?.href;
                      const isExternal = href?.startsWith("http");
                      return (
                        <a
                          href={href}
                          target={isExternal ? "_blank" : undefined}
                          rel={isExternal ? "noopener noreferrer" : undefined}
                          className="text-primary font-medium hover:underline decoration-primary/30 underline-offset-4"
                        >
                          {children}
                        </a>
                      );
                    },
                  },
                  list: {
                    bullet: ({ children }) => (
                      <ul className="list-disc list-outside ml-6 space-y-2 mb-6 text-muted-foreground">
                        {children}
                      </ul>
                    ),
                    number: ({ children }) => (
                      <ol className="list-decimal list-outside ml-6 space-y-2 mb-6 text-muted-foreground">
                        {children}
                      </ol>
                    ),
                  },
                }}
              />
            </div>

            {/**stats from CMS */}
            {profile.stats && profile.stats.length > 0 && (
              <div className="mt-10 pt-8 border-t border-border/50">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-6">
                  {profile.stats.map((stat: Stat, index: number) => (
                    <motion.div
                      key={`${stat.label}-${index}`}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.5, delay: 0.6 + index * 0.1 }}
                      className="text-center p-4 bg-muted/30 rounded-xl hover:bg-muted/50 transition-colors border border-transparent hover:border-primary/10"
                    >
                      <div className="text-3xl font-bold text-primary mb-1">
                        {stat.value}
                      </div>
                      <div className="text-sm font-medium text-muted-foreground">
                        {stat.label}
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
