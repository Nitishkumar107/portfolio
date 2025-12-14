import HeroSection from "./sections/HeroSection";
import { AboutSection } from "./sections/AboutSection";
import { SkillSection } from "./sections/SkillSection";
import { ExperienceSection } from "./sections/ExperienceSection";
import { EducationSection } from "./sections/EducationSection";
import { TestimonialSection } from "./sections/TestimonialSection";
import { ContactSection } from "./sections/ContactSection";
import { ProjectSection } from "./sections/ProjectSection";
import { CertificationSection } from "./sections/CertificationSection";
import { AchievementSection } from "./sections/AchievementSection";
import { BlogSection } from "./sections/BlogSection";
import { ServiceSection } from "./sections/ServiceSection";
import { SpeakingSection } from "./sections/SpeakingSection";
import { ContributionSection } from "./sections/ContributionSection";
import { OpenSourceSection } from "./sections/OpenSourceSection";
import { MentorshipSection } from "./sections/MentorshipSection";
import { SiteSettingsSection } from "./sections/SiteSettingsSection";
import { NavigationSection } from "./sections/NavigationSection";
import { AuthorSection } from "./sections/AuthorSection";
import { CategorySection } from "./sections/CategorySection";
import { PageSection } from "./sections/PageSection";
import { ArticleSection } from "./sections/ArticleSection";
import { SocialMediaSection } from "./sections/SocialMediaSection";

import { currentUser } from "@clerk/nextjs/server";

async function PortfolioContent() {
  const user = await currentUser();

  if (!user) {
    return <HeroSection />;
  }

  return (
    <>
      <HeroSection />
      <AboutSection />
      <SkillSection />
      <ExperienceSection />
      <EducationSection />
      <ProjectSection />
      <CertificationSection />
      <AchievementSection />
      <BlogSection />
      <ServiceSection />
      <SpeakingSection />
      <ContributionSection />
      <OpenSourceSection />
      <MentorshipSection />
      <TestimonialSection />
      <ContactSection />
      <SiteSettingsSection />
      <NavigationSection />
      <AuthorSection />
      <CategorySection />
      <PageSection />
      <ArticleSection />
      <SocialMediaSection />
    </>
  );
}

export default PortfolioContent;
