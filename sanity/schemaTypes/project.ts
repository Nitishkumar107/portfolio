import { defineArrayMember, defineField, defineType } from "sanity";
import { hasMetric, textQuality } from "../lib/quality";

export const PROJECT_CATEGORIES = [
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
];

export default defineType({
  name: "project",
  title: "Projects",
  type: "document",
  groups: [
    { name: "overview", title: "Overview", default: true },
    { name: "caseStudy", title: "Case study" },
    { name: "media", title: "Links & media" },
    { name: "ai", title: "AI twin (private)" },
  ],
  fields: [
    // ---------- Overview ----------
    defineField({
      name: "title",
      title: "Project Title",
      type: "string",
      group: "overview",
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      group: "overview",
      options: { source: "title", maxLength: 96 },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "tagline",
      title: "Tagline",
      type: "string",
      group: "overview",
      description: "Short one-liner about the project",
      validation: (Rule) => [Rule.max(150), Rule.custom(textQuality).warning()],
    }),
    defineField({
      name: "coverImage",
      title: "Cover Image",
      type: "image",
      group: "overview",
      options: { hotspot: true },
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
      name: "company",
      title: "Built at",
      type: "reference",
      to: [{ type: "experience" }],
      group: "overview",
      description:
        "The job this project belongs to. Leave empty for personal projects.",
    }),
    defineField({
      name: "role",
      title: "My role",
      type: "string",
      group: "overview",
      description: 'e.g. "Architect & lead developer"',
    }),
    defineField({
      name: "duration",
      title: "Duration",
      type: "string",
      group: "overview",
      description: 'e.g. "6 months" or "Apr 2026 – present"',
    }),
    defineField({
      name: "client",
      title: "Client",
      type: "string",
      group: "overview",
      description:
        'Client or customer name. If confidential, write a description instead (e.g. "Enterprise customer").',
    }),
    defineField({
      name: "confidential",
      title: "Confidential",
      type: "boolean",
      group: "overview",
      initialValue: false,
      description:
        "Hides the client name everywhere public and tells the AI twin never to reveal it.",
    }),
    defineField({
      name: "visibility",
      title: "Visibility",
      type: "string",
      group: "overview",
      initialValue: "public",
      options: {
        list: [
          { title: "Public (site + AI twin)", value: "public" },
          { title: "AI twin only (not shown on site)", value: "twin-only" },
          { title: "Hidden", value: "hidden" },
        ],
        layout: "radio",
      },
    }),
    defineField({
      name: "technologies",
      title: "Technologies Used",
      type: "array",
      group: "overview",
      of: [{ type: "reference", to: [{ type: "skill" }] }],
      description:
        "Key skills (max 8). They power skill depth and evidence links. Put the full stack under Case study → Stack.",
      validation: (Rule) => Rule.max(8),
    }),
    defineField({
      name: "category",
      title: "Project Category",
      type: "string",
      group: "overview",
      options: { list: PROJECT_CATEGORIES },
      validation: (Rule) => Rule.required(),
    }),
    defineField({
      name: "featured",
      title: "Featured Project",
      type: "boolean",
      group: "overview",
      description: "Show this project permanently on the homepage",
      initialValue: false,
    }),
    defineField({
      name: "order",
      title: "Display Order",
      type: "number",
      group: "overview",
      description: "Lower numbers appear first (0-99)",
      initialValue: 0,
      validation: (Rule) => Rule.min(0).max(99),
    }),

    // ---------- Case study ----------
    defineField({
      name: "problem",
      title: "Problem",
      type: "text",
      rows: 4,
      group: "caseStudy",
      description: "What was broken or missing, and for whom?",
      validation: (Rule) => Rule.custom(textQuality).warning(),
    }),
    defineField({
      name: "solution",
      title: "Solution",
      type: "array",
      group: "caseStudy",
      of: [defineArrayMember({ type: "block" })],
      description: "What you built and how. Use bullets for components.",
    }),
    defineField({
      name: "results",
      title: "Results",
      type: "array",
      group: "caseStudy",
      description: "Measured outcomes. Numbers make case studies credible.",
      of: [
        defineArrayMember({
          type: "object",
          name: "result",
          fields: [
            defineField({
              name: "metric",
              title: "Metric",
              type: "string",
              description: 'e.g. "Testing effort"',
              validation: (Rule) => Rule.required(),
            }),
            defineField({
              name: "value",
              title: "Value",
              type: "string",
              description: 'e.g. "8 h → 5 min"',
              validation: (Rule) => [
                Rule.required(),
                Rule.custom(hasMetric).warning(),
              ],
            }),
            defineField({
              name: "context",
              title: "Context",
              type: "string",
            }),
          ],
          preview: {
            select: { title: "value", subtitle: "metric" },
          },
        }),
      ],
    }),
    defineField({
      name: "architecture",
      title: "Architecture diagram (Mermaid)",
      type: "text",
      rows: 12,
      group: "caseStudy",
      description:
        "Mermaid syntax, rendered as a diagram on the project page. Start with e.g. `graph TD`. Preview at mermaid.live",
      validation: (Rule) =>
        Rule.custom((value?: string) => {
          if (!value) return true;
          return /^\s*(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram|erDiagram|journey|gantt|mindmap|timeline|C4Context)/.test(
            value,
          )
            ? true
            : "Should start with a Mermaid diagram type, e.g. `graph TD`";
        }).warning(),
    }),
    defineField({
      name: "stackGroups",
      title: "Stack",
      type: "array",
      group: "caseStudy",
      description:
        'Full stack grouped by layer, e.g. "AI/LLM" → NIM, vLLM, ... (free text, no limit)',
      of: [
        defineArrayMember({
          type: "object",
          name: "stackGroup",
          fields: [
            defineField({
              name: "label",
              title: "Layer",
              type: "string",
              validation: (Rule) => Rule.required(),
            }),
            defineField({
              name: "items",
              title: "Technologies",
              type: "array",
              of: [{ type: "string" }],
              options: { layout: "tags" },
            }),
          ],
          preview: {
            select: { title: "label", items: "items" },
            prepare: ({ title, items }) => ({
              title,
              subtitle: (items ?? []).join(", "),
            }),
          },
        }),
      ],
    }),
    defineField({
      name: "highlights",
      title: "How I worked",
      type: "array",
      group: "caseStudy",
      of: [{ type: "string" }],
      description:
        "Short sidebar bullets about your approach (e.g. FDE practices).",
    }),
    defineField({
      name: "relatedServices",
      title: "Related services",
      type: "array",
      group: "caseStudy",
      of: [{ type: "reference", to: [{ type: "service" }] }],
      description: "Shown as 'Want this for your business?' links.",
    }),

    // ---------- Links & media ----------
    defineField({
      name: "liveUrl",
      title: "Live URL",
      type: "url",
      group: "media",
      description: "Link to the live project",
    }),
    defineField({
      name: "githubUrl",
      title: "GitHub URL",
      type: "url",
      group: "media",
      description: "Link to the GitHub repository",
    }),
    defineField({
      name: "demoUrl",
      title: "Demo URL",
      type: "url",
      group: "media",
      description: "Interactive demo (e.g. an AI Lab page)",
    }),
    defineField({
      name: "videoUrl",
      title: "Video URL",
      type: "url",
      group: "media",
      description: "YouTube / Loom walkthrough",
    }),
    defineField({
      name: "gallery",
      title: "Gallery",
      type: "array",
      group: "media",
      of: [
        defineArrayMember({
          type: "image",
          options: { hotspot: true },
          fields: [
            { name: "alt", type: "string", title: "Alternative Text" },
            { name: "caption", type: "string", title: "Caption" },
          ],
        }),
      ],
    }),

    // ---------- AI twin ----------
    defineField({
      name: "aiNotes",
      title: "Private notes for the AI twin",
      type: "text",
      rows: 10,
      group: "ai",
      description:
        "Never shown on the site. Extra context the AI twin uses to answer deep questions: trade-offs, hard problems, lessons, interview stories.",
    }),
  ],
  preview: {
    select: {
      title: "title",
      media: "coverImage",
      category: "category",
      featured: "featured",
      visibility: "visibility",
    },
    prepare({ title, media, category, featured, visibility }) {
      const categoryLabel =
        PROJECT_CATEGORIES.find((c) => c.value === category)?.title ?? category;
      const flags = [
        featured && "Featured",
        visibility && visibility !== "public" && visibility,
      ].filter(Boolean);
      return {
        title,
        subtitle: [categoryLabel, ...flags].join(" • "),
        media,
      };
    },
  },
});
