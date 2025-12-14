import { defineField, defineType } from "sanity";

export default defineType({
  name: "skill",
  title: "Skills",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Skill Name",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "category",
      title: "Category",
      type: "string",
      options: {
        list: [
          { title: "Frontend", value: "frontend" },
          { title: "Backend", value: "backend" },
          { title: "AI/ML", value: "ai-ml" },
          { title: "DevOps", value: "devops" },
          { title: "Database", value: "database" },
          { title: "Mobile", value: "mobile" },
          { title: "Cloud", value: "cloud" },
          { title: "Testing", value: "testing" },
          { title: "Design", value: "design" },
          { title: "Security", value: "security" },
          { title: "API", value: "api" },
          { title: "Microservices", value: "microservices" },
          { title: "Blockchain", value: "blockchain" },
          { title: "IoT", value: "iot" },
          { title: "AR/VR", value: "ar-vr" },
          { title: "Game Development", value: "game-dev" },
          { title: "Desktop Apps", value: "desktop" },
          { title: "Web Scraping", value: "web-scraping" },
          { title: "Automation", value: "automation" },
          { title: "Performance", value: "performance" },
          { title: "Other", value: "other" },
        ],
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "percentage",
      title: "Proficiency Percentage",
      type: "number",
      description: "0-100 for visual progress bars",
      validation: (Rule) => Rule.min(0).max(100),
    }),
    defineField({
      name: "yearOfExperience",
      title: "Years of Experience",
      type: "number",
      description:
        "Hex color code for the  skill badge (e.g., #61DAFB for React)",
    }),
  ],
  preview: {
    select: {
      title: "name",
      subtitle: "category",
      percentage: "percentage",
      yearOfExperience: "yearOfExperience",
    },
    prepare(selection) {
      const { title, subtitle, percentage, yearOfExperience } = selection;
      return {
        title: title,
        subtitle: `${subtitle} • ${percentage}% • ${yearOfExperience} year${yearOfExperience !== 1 ? "s" : ""} experience`,
      };
    },
  },
});
