import { defineField, defineType } from "sanity";

export default defineType({
  name: "project",
  title: "Projects",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Project Title",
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
      name: "tagline",
      title: "Tagline",
      type: "string",
      description: "Short one-liner about the project",
      validation: (Rule) => Rule.max(150),
    }),
    defineField({
      name: "coverImage",
      title: "Cover Image",
      type: "image",
      options: {
        hotspot: true,
      },
      fields: [
        {
          name: "alt",
          type: "string",
          title: "Alternative Text",
          description: "Describe the image for accessibility",
        },
      ],
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "technologies",
      title: "Technologies Used",
      type: "array",
      of: [{ type: "reference", to: [{ type: "skill" }] }],
      description: "Select from your skills list (max 6 recommended)",
      validation: (Rule) => Rule.max(8),
    }),
    defineField({
      name: "category",
      title: "Project Category",
      type: "string",
      options: {
        list: [
          { title: "Web Application", value: "web-app" },
          { title: "Mobile App", value: "mobile-app" },
          { title: "AI/ML Project", value: "ai-ml" },
          { title: "API/Backend", value: "api-backend" },
          { title: "DevOps/Infrastructure", value: "devops" },
          { title: "Open Source", value: "open-source" },
          { title: "CLI Tool", value: "cli-tool" },
          { title: "Desktop App", value: "desktop-app" },
          { title: "Browser Extension", value: "browser-extension" },
          { title: "Game", value: "game" },
          { title: "SaaS Product", value: "saas" },
          { title: "Enterprise Solution", value: "enterprise" },
          { title: "Startup MVP", value: "mvp" },
          { title: "Productivity Tool", value: "productivity" },
          { title: "Marketing Automation", value: "marketing" },
          { title: "Analytics Dashboard", value: "analytics" },
          { title: "Customer Portal", value: "customer-portal" },
          { title: "Content Management", value: "cms" },
          { title: "Payment Integration", value: "payment" },
          { title: "Security Solution", value: "security" },
          { title: "AI Automation", value: "ai-automation" },
          { title: "Other", value: "other" },
        ],
      },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "liveUrl",
      title: "Live URL",
      type: "url",
      description: "Link to the live project",
    }),
    defineField({
      name: "githubUrl",
      title: "GitHub URL",
      type: "url",
      description: "Link to the Github repository",
    }),
    defineField({
      name: "featured",
      title: "featured Project",
      type: "boolean",
      description: "Show this project permanently on the homepage",
      initialValue: false,
    }),

    defineField({
      name: "order",
      title: "Display Order",
      type: "number",
      description: "Lower numbers appear first (0-99)",
      initialValue: 0,
      validation: (Rule) => Rule.min(0).max(99),
    }),
  ],
  // need to complete this preview
  preview: {
    select: {
      title: "title",
      media: "coverImage",
      category: "category",
      featured: "featured",
    },
    prepare(selection) {
      const { title, media, category, featured } = selection;

      // Get category display name
      const categoryMap = {
        "web-app": "Web App",
        "mobile-app": "Mobile App",
        "ai-ml": "AI/ML",
        "api-backend": "API/Backend",
        devops: "DevOps",
        "open-source": "Open Source",
        "cli-tool": "CLI Tool",
        "desktop-app": "Desktop App",
        "browser-extension": "Browser Extension",
        game: "Game",
        saas: "SaaS",
        enterprise: "Enterprise",
        mvp: "MVP",
        productivity: "Productivity",
        marketing: "Marketing",
        analytics: "Analytics",
        "customer-portal": "Customer Portal",
        cms: "CMS",
        payment: "Payment",
        security: "Security",
        "ai-automation": "AI Automation",
        other: "Other",
      };

      const categoryLabel =
        categoryMap[category as keyof typeof categoryMap] || category;

      return {
        title: title,
        subtitle: `${categoryLabel}${featured ? " • Featured" : ""}`,
        media: media,
      };
    },
  },
});
