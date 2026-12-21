import { defineField, defineType } from "sanity";

export default defineType({
  name: "service",
  title: "Services",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Service Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: {
        source: "title",
        maxLength: 96,
      },
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "excerpt",
      title: "Excerpt",
      type: "text",
      description: "Brief summary of the service",
      validation: (Rule) => Rule.max(300),
    }),

    defineField({
      name: "description",
      title: "Description",
      type: "array",
      of: [{ type: "block" }],
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "icon",
      title: "Icon",
      type: "image",
      description: "Service icon or image",
    }),

    defineField({
      name: "category",
      title: "Category",
      type: "string",
      options: {
        list: [
          { title: "Web Development", value: "web-development" },
          { title: "Mobile Development", value: "mobile-development" },
          { title: "UI/UX Design", value: "ui-ux-design" },
          { title: "Consulting", value: "consulting" },
          { title: "Maintenance", value: "maintenance" },
          { title: "Training", value: "training" },
          { title: "Support", value: "support" },
          { title: "AI/ML Development", value: "ai-ml-development" },
          { title: "AI Automation", value: "ai-automation" },
          { title: "Automation", value: "automation" },
          { title: "SaaS Products", value: "saas-products" },
          { title: "Web Extensions", value: "web-extensions" },
          { title: "Cloud Solutions", value: "cloud-solutions" },
          { title: "DevOps", value: "devops" },
          { title: "Data Analytics", value: "data-analytics" },
          { title: "Data Science", value: "data-science" },
          { title: "Blockchain Development", value: "blockchain-development" },
          { title: "E-commerce Solutions", value: "e-commerce-solutions" },
          { title: "API Development", value: "api-development" },
          { title: "Digital Marketing", value: "digital-marketing" },
          { title: "Social Media", value: "social-media" },
          { title: "Cybersecurity", value: "cybersecurity" },
          { title: "Business Consulting", value: "business-consulting" },
          { title: "Content Creation", value: "content-creation" },
          { title: "Quality Assurance", value: "quality-assurance" },
          { title: "Innovation", value: "innovation" },
          { title: "Other", value: "other" },
        ],
      },
    }),

    defineField({
      name: "price",
      title: "Price",
      type: "string",
      description: "Price or pricing information",
    }),

    defineField({
      name: "duration",
      title: "Duration",
      type: "string",
      description: "Estimated time to complete the service",
    }),

    defineField({
      name: "features",
      title: "Key Features",
      type: "array",
      of: [{ type: "string" }],
      description: "List of key features or benefits",
    }),

    defineField({
      name: "order",
      title: "Display Order",
      type: "number",
      description: "Lower numbers appear first (0-99)",
      initialValue: 0,
      validation: (Rule) => Rule.min(0).max(99),
    }),

    defineField({
      name: "featured",
      title: "Featured Service",
      type: "boolean",
      initialValue: false,
      description: "Show this service prominently",
    }),

    defineField({
      name: "status",
      title: "Status",
      type: "string",
      options: {
        list: [
          { title: "Active", value: "active" },
          { title: "Inactive", value: "inactive" },
          { title: "Archived", value: "archived" },
        ],
      },
      initialValue: "active",
    }),
  ],
  preview: {
    select: {
      title: "title",
      subtitle: "category",
      media: "icon",
    },
  },
});
