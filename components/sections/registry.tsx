import type { ComponentType } from "react";
import { AboutSection } from "./AboutSection";
import { AchievementSection } from "./AchievementSection";
import { BlogSection } from "./BlogSection";
import { CertificationSection } from "./CertificationSection";
import { ContactSection } from "./ContactSection";
import { ContributionSection } from "./ContributionSection";
import { EducationSection } from "./EducationSection";
import { ExperienceSection } from "./ExperienceSection";
import HeroSection from "./HeroSection";
import { MentorshipSection } from "./MentorshipSection";
import { OpenSourceSection } from "./OpenSourceSection";
import { ProjectSection } from "./ProjectSection";
import { ServiceSection } from "./ServiceSection";
import { SkillSection } from "./SkillSection";
import { SpeakingSection } from "./SpeakingSection";
import { TestimonialSection } from "./TestimonialSection";

// Public homepage sections. Internal CMS types (siteSettings, navigation, author,
// category, page, article, socialMedia) are intentionally not listed: they are data, not sections.
// Adding a new section type is the only change that needs code: add it here and to
// SECTION_OPTIONS in sanity/schemaTypes/homePage.ts.
export const SECTION_REGISTRY = {
  hero: HeroSection,
  about: AboutSection,
  services: ServiceSection,
  projects: ProjectSection,
  experience: ExperienceSection,
  skills: SkillSection,
  testimonials: TestimonialSection,
  achievements: AchievementSection,
  certifications: CertificationSection,
  education: EducationSection,
  openSource: OpenSourceSection,
  contributions: ContributionSection,
  speaking: SpeakingSection,
  mentorship: MentorshipSection,
  blog: BlogSection,
  contact: ContactSection,
} satisfies Record<string, ComponentType>;

export type SectionKey = keyof typeof SECTION_REGISTRY;

// Used when no homePage document exists in Sanity.
// Order follows the visitor funnel: who → what I offer → proof → background → contact.
export const DEFAULT_SECTION_ORDER: SectionKey[] = [
  "hero",
  "about",
  "services",
  "projects",
  "experience",
  "skills",
  "testimonials",
  "achievements",
  "certifications",
  "education",
  "openSource",
  "contributions",
  "speaking",
  "mentorship",
  "blog",
  "contact",
];

export function isSectionKey(value: unknown): value is SectionKey {
  return typeof value === "string" && value in SECTION_REGISTRY;
}
