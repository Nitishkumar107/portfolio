import { defineField, defineType } from "sanity";

export default defineType({
  name: "testimonial",
  title: "Testimonial",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Name",
      type: "string",
      validation: (Rule) => Rule.required(),
      description: "Full name of the person providing the testimonial",
    }),
    defineField({
      name: "role",
      title: "Role/Position",
      type: "string",
      description: "Job title or position of the person",
    }),
    defineField({
      name: "company",
      title: "Company",
      type: "string",
      description: "Company where the person works or was associated with",
    }),
    defineField({
      name: "avatar",
      title: "Avatar",
      type: "image",
      options: {
        hotspot: true,
      },
      validation: (Rule) => Rule.required(),
      description: "Profile image of the person",
    }),
    defineField({
      name: "content",
      title: "Testimonial Content",
      type: "text",
      validation: (Rule) => Rule.required().min(10),
      description: "The actual testimonial text content",
    }),
    defineField({
      name: "rating",
      title: "Rating",
      type: "number",
      validation: (Rule) => Rule.required().min(1).max(5),
      options: {
        list: [
          { title: "1 Star", value: 1 },
          { title: "2 Stars", value: 2 },
          { title: "3 Stars", value: 3 },
          { title: "4 Stars", value: 4 },
          { title: "5 Stars", value: 5 },
        ],
      },
      description: "Rating out of 5 stars",
    }),
    defineField({
      name: "isFeatured",
      title: "Featured Testimonial",
      type: "boolean",
      initialValue: false,
      description: "Mark this testimonial as featured on the website",
    }),
    defineField({
      name: "status",
      title: "Status",
      type: "string",
      options: {
        list: [
          { title: "Draft", value: "draft" },
          { title: "Published", value: "published" },
          { title: "Archived", value: "archived" },
        ],
      },
      initialValue: "draft",
      description: "Status of the testimonial",
    }),
    defineField({
      name: "socialLinks",
      title: "Social Media Links",
      type: "array",
      of: [
        {
          type: "object",
          fields: [
            defineField({
              name: "platform",
              title: "Platform",
              type: "string",
              options: {
                list: [
                  { title: "GitHub", value: "github" },
                  { title: "LinkedIn", value: "linkedin" },
                  { title: "Twitter/X", value: "twitter" },
                  { title: "Personal Website", value: "website" },
                  { title: "Medium", value: "medium" },
                  { title: "Dev.to", value: "devto" },
                  { title: "YouTube", value: "youtube" },
                  { title: "Stack Overflow", value: "stackoverflow" },
                ],
              },
              description: "Select the social media platform",
            }),
            defineField({
              name: "url",
              title: "URL",
              type: "url",
              validation: (Rule) => Rule.required(),
              description: "Full URL to the social media profile",
            }),
          ],
        },
      ],
      description: "Links to the person's social media profiles",
    }),
  ],
  preview: {
    select: {
      title: "name",
      subtitle: "company",
      media: "avatar",
    },
  },
});
