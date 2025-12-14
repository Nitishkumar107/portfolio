import { defineField, defineType } from "sanity";

export default defineType({
  name: "achievement",
  title: "Achievements",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Achievement Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "description",
      title: "Description",
      type: "text",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "achievementDate",
      title: "Achievement Date",
      type: "date",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "issuer",
      title: "Issuer/Organization",
      type: "string",
      description: "Organization or person who awarded this achievement",
    }),

    defineField({
      name: "category",
      title: "Category",
      type: "string",
      options: {
        list: [
          { title: "Academic", value: "academic" },
          { title: "Professional", value: "professional" },
          { title: "Technical", value: "technical" },
          { title: "Leadership", value: "leadership" },
          { title: "Community", value: "community" },
          { title: "Recognition", value: "recognition" },
          { title: "Competition", value: "competition" },
          { title: "Other", value: "other" },
        ],
      },
    }),

    defineField({
      name: "achievementImage",
      title: "Achievement Image",
      type: "image",
      description: "Upload image or badge for this achievement",
    }),

    defineField({
      name: "featured",
      title: "Featured Achievement",
      type: "boolean",
      initialValue: false,
      description: "Show this achievement prominently",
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
  preview: {
    select: {
      title: "title",
      subtitle: "issuer",
      media: "achievementImage",
    },
  },
});
