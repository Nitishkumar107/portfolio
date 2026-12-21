import { ArrowRight, Mic } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { defineQuery } from "next-sanity";
import { urlFor } from "@/sanity/lib/image";
import { sanityFetch } from "@/sanity/lib/live";
import { BackgroundRippleEffect } from "../ui/background-ripple-effect";
import { currentUser } from "@clerk/nextjs/server";
import { SignInButton } from "@clerk/nextjs";

const HERO_QUERY = defineQuery(`*[_id == "singleton-profile"][0]{
    firstName,
    lastName,
    headLine,
    headlineStaticText,
    headlineAnimatedWords,
    headLineAnimationDuration,
    shortBio,
    email,
    phone,
    Location,
    availability,
    socialLinks,
    yearOfExperience,
    profileImage,
    "experienceRanges": *[_type == "experience"]{ startDate, endDate, current }
}`);

import { LayoutTextFlip } from "../ui/layout-text-flip";
import { CallAgent } from "../CallAgent";
import { experienceYearsLabel } from "@/lib/experience";

async function HeroSection() {
  const { data: profile } = await sanityFetch({ query: HERO_QUERY });
  const user = await currentUser();

  if (!profile) {
    return null;
  }

  // Computed from job dates (overlaps counted once); the manual profile field is only a fallback
  const yearsOfExperience =
    experienceYearsLabel(profile.experienceRanges ?? []) ??
    profile.yearOfExperience;

  return (
    <section
      id="home"
      className="relative min-h-screen flex items-center justify-center px-6 py-20 overflow-hidden"
    >
      <BackgroundRippleEffect cellSize={10} />
      <div className="relative z-10 container mx-auto max-w-6xl">
        <div className="@container">
          <div className="grid grid-cols-1 @3xl:grid-cols-2 gap-8 @lg:gap-12 items-center">
            {/** Text Content */}
            <div className="@container/hero space-y-4 @md/hero:space-y-6">
              <h1 className="text-4xl @md/hero:text-5xl @lg/hero:text-7xl font-bold tracking-tight">
                {profile.firstName} {profile.lastName}
              </h1>

              {profile.headlineStaticText &&
                profile.headlineAnimatedWords &&
                profile.headlineAnimatedWords.length > 0 ? (
                <LayoutTextFlip
                  text={profile.headlineStaticText}
                  word={profile.headlineAnimatedWords}
                  duration={profile.headLineAnimationDuration || 3000}
                  className="text-xl @md/hero:text-2xl @lg/hero:text-3xl text-muted-foreground font-medium"
                />
              ) : profile.headLine ? (
                <p className="text-xl @md/hero:text-2xl @lg/hero:text-3xl text-muted-foreground font-medium">
                  {profile.headLine}
                </p>
              ) : (
                <p className="text-base @md/hero:text-lg text-muted-foreground leading-relaxed">
                  {profile.shortBio}
                </p>
              )}

              {/* Year of Experience Badge */}
              {yearsOfExperience && (
                <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-2 rounded-full text-sm font-medium">
                  <span className="w-2 h-2 bg-primary rounded-full"></span>
                  {yearsOfExperience}+ Years of Experience
                </div>
              )}
              {/** short bio */}
              {profile.shortBio && (
                <p className="text-base @md/hero:text-lg text-muted-foreground leading-relaxed">
                  {profile.shortBio}
                </p>
              )}

              {profile.socialLinks && (
                <div className="flex flex-wrap gap-3 @md/hero:gap-4 pt-4">
                  {(profile.socialLinks as any).github && (
                    <Link
                      href={(profile.socialLinks as any).github}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 @md/hero:px-6 @md/hero:py-3 rounded-lg border hover:bg-accent transition-colors text-sm @md/hero:text-base"
                    >
                      GitHub
                    </Link>
                  )}
                  {(profile.socialLinks as any).linkedin && (
                    <Link
                      href={(profile.socialLinks as any).linkedin}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 @md/hero:px-6 @md/hero:py-3 rounded-lg border hover:bg-accent transition-colors text-sm @md/hero:text-base"
                    >
                      LinkedIn
                    </Link>
                  )}
                  {(profile.socialLinks as any).twitter && (
                    <Link
                      href={(profile.socialLinks as any).twitter}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 @md/hero:px-6 @md/hero:py-3 rounded-lg border hover:bg-accent transition-colors text-sm @md/hero:text-base"
                    >
                      Twitter
                    </Link>
                  )}
                  <Link
                    href="/resume.pdf"
                    target="_blank"
                    className="px-4 py-2 @md/hero:px-6 @md/hero:py-3 rounded-lg border border-primary/40 text-primary hover:bg-primary/10 transition-colors text-sm @md/hero:text-base font-medium"
                  >
                    Resume (PDF)
                  </Link>
                  {(profile.socialLinks as any).website && (
                    <Link
                      href={(profile.socialLinks as any).website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2 @md/hero:px-6 @md/hero:py-3 rounded-lg border hover:bg-accent transition-colors text-sm @md/hero:text-base"
                    >
                      Website
                    </Link>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-6">
                <Link
                  href="#contact"
                  className="group relative inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-primary to-purple-600 text-primary-foreground rounded-full font-semibold text-lg shadow-lg shadow-primary/25 hover:shadow-xl hover:shadow-primary/40 hover:scale-105 transition-all duration-300"
                >
                  Book a free consultation
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Link>

                {/* The AI agent stays behind sign-in until the local AI (P2) replaces the paid cloud services */}
                {user ? (
                  <CallAgent />
                ) : (
                  <SignInButton mode="modal">
                    <span className="inline-flex items-center gap-2 px-6 py-4 rounded-full border border-primary text-primary font-medium hover:bg-primary/10 transition-colors cursor-pointer">
                      <Mic className="w-5 h-5" />
                      Talk to my AI agent
                    </span>
                  </SignInButton>
                )}
              </div>
            </div>

            {/** Profile Image Section */}
            {profile.profileImage && (
              <div className="flex justify-center @3xl:justify-end">
                <div className="relative">
                  <div className="relative w-64 h-64 @md:w-80 @md:h-80 @lg:w-96 @lg:h-96 rounded-full overflow-hidden border-4 border-primary/20">
                    <Image
                      src={urlFor(profile.profileImage)
                        .width(800)
                        .height(800)
                        .url()}
                      alt={`${profile.firstName} ${profile.lastName}`}
                      fill
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                      className="object-cover"
                    />
                  </div>
                  {profile.availability && (
                    <div className="absolute -bottom-2 left-1/2 transform -translate-x-1/2 bg-background border border-primary/20 rounded-full px-4 py-1 shadow-lg">
                      <span
                        className={`inline-block w-2 h-2 rounded-full mr-2 ${profile.availability === "available"
                            ? "bg-green-500"
                            : profile.availability === "open"
                              ? "bg-yellow-500"
                              : "bg-red-500"
                          }`}
                      ></span>
                      <span className="text-sm font-medium capitalize">
                        {profile.availability}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default HeroSection;
