//import { title } from "process";
import { defineField, defineType } from "sanity";

export default defineType({
  name: "profile",
  title: "profile",
  type: "document",
  fields: [
    defineField({
      name: "firstName",
      title: "FirstName",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "lastName",
      title: "LastName",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "headLine",
      title: "Professional HeadLine",
      type: "string",
      description: "e.g., 'Full-stack Developer & AI Engineer",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "headlineStaticText",
      title: "Headline Static Text",
      type: "string",
      description:
        "The static part of your headline that doesn't animate (e.g., 'I build')",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "headlineAnimatedWords",
      title: "Headline Animated Words",
      type: "array",
      of: [{ type: "string" }],
      description:
        'List of words that will animate/rotate in the headline (e.g., ["web apps", "AI solutions", "mobile experiences"])',
      validation: (Rule) => Rule.required().min(1),
    }),

    defineField({
      name: "headLineAnimationDuration",
      title: "Headline Animation Duration (ms)",
      type: "number",
      description:
        "How long each word stays visible before flipping (default: 3000ms",
      initialValue: 3000,
      validation: (Rule) => Rule.min(1000).max(10000),
    }),

    defineField({
      name: "shortBio",
      title: "Short Bio",
      type: "text",
      rows: 3,
      description: "Brif introduction (2-3 sentences)",
      validation: (Rule) => Rule.required().max(400),
    }),

    defineField({
      name: "fullBio",
      title: "Full Bio",
      type: "array",
      of: [{ type: "block" }],
      description: "Detailed about section with rich text formatting",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "resumeHeadline",
      title: "Résumé Headline",
      type: "string",
      description:
        "Printed under your name on the PDF résumé. Leave empty to use the Professional Headline.",
    }),

    defineField({
      name: "resumeSummary",
      title: "Résumé Summary",
      type: "text",
      rows: 4,
      description:
        "Summary paragraph on the PDF résumé. Leave empty to use the Short Bio.",
      validation: (Rule) => Rule.max(700),
    }),

    defineField({
      name: "resumeHighlights",
      title: "Résumé Highlights",
      type: "array",
      of: [{ type: "string" }],
      description:
        "Your strongest results, printed near the top of the PDF résumé (up to 6).",
      validation: (Rule) => Rule.max(6),
    }),

    defineField({
      name: "profileImage",
      title: "Profile Image",
      type: "image",
      options: {
        hotspot: true,
      },
      fields: [
        {
          name: "alt",
          type: "string",
          title: "Alternative Text",
          description: "Import for SEO and accessibility",
        },
      ],
    }),

    defineField({
      name: "email",
      title: "Email",
      type: "string",
      validation: (Rule) => Rule.required().email(),
    }),

    defineField({
      name: "phone",
      title: "Phone Number",
      type: "string",
    }),

    defineField({
      name: "Location",
      title: "Location",
      type: "string",
      description: "E.g., 'San Francisco, CA' or 'Remote' ",
    }),

    defineField({
      name: "availability",
      title: "Availability Status",
      type: "string",
      options: {
        list: [
          { title: "Available for hire ", value: "available" },
          { title: "Open to opportunities", value: "open" },
          { title: "Not looting", value: "unavailable" },
        ],
      },
    }),

    defineField({
      name: "socialLinks",
      title: "Social Links",
      type: "object",
      fields: [
        { name: "github", title: "GitHub", type: "url" },
        { name: "linkedin", title: "LinkedIn", type: "url" },
        { name: "twitter", title: "Twitter/X", type: "url" },
        { name: "website", title: "Personal Website", type: "url" },
        { name: "medium", title: "Medium", type: "url" },
        { name: "devto", title: "Dev.to", type: "url" },
        { name: "youtube", title: "YouTube", type: "url" },
        { name: "stackoverflow", title: "Stack Overflow", type: "url" },
      ],
    }),
    defineField({
      name: "yearOfExperience",
      title: "Year of Experience",
      type: "number",
      validation: (Rule) => Rule.min(0),
    }),
    defineField({
      name: "status",
      title: "Profile Statistics",
      type: "array",
      description: "Key statistics to display on your about section",
      of: [
        {
          type: "object",
          fields: [
            {
              name: "label",
              title: "Label",
              type: "string",
              validation: (Rule) => Rule.required(),
            },

            {
              name: "value",
              title: "Value",
              type: "string",
              description: "E.g., '50+', '100', '24/7' ",
              validation: (Rule) => Rule.required(),
            },
          ],
          preview: {
            select: {
              title: "label",
              subtitle: "value",
            },
          },
        },
      ],
    }),
  ],
  preview: {
    select: {
      title: "firstName",
      subtitle: "headLine",
      media: "profileImage",
    },
    prepare(selection) {
      const { title, subtitle, media } = selection;
      return {
        title: title,
        subtitle: subtitle,
        media: media,
      };
    },
  },
});
