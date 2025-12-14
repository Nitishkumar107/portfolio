import { defineField, defineType } from "sanity";

export default defineType({
  name: "contact",
  title: "Contact Information",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Contact Name",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "email",
      title: "Email Address",
      type: "string",
      validation: (Rule) => Rule.required().email(),
    }),

    defineField({
      name: "phone",
      title: "Phone Number",
      type: "string",
    }),

    defineField({
      name: "address",
      title: "Address",
      type: "text",
    }),

    defineField({
      name: "website",
      title: "Website",
      type: "url",
      validation: (Rule) => Rule.required(),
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
            }),
            defineField({
              name: "url",
              title: "URL",
              type: "url",
              validation: (Rule) => Rule.required(),
            }),
          ],
        },
      ],
    }),

    defineField({
      name: "mapLocation",
      title: "Map Location",
      type: "geopoint",
    }),

    defineField({
      name: "isPrimary",
      title: "Primary Contact",
      type: "boolean",
      initialValue: false,
      description: "Set as the primary contact for the organization",
    }),

    defineField({
      name: "contactType",
      title: "Contact Type",
      type: "string",
      options: {
        list: [
          { title: "General", value: "general" },
          { title: "Support", value: "support" },
          { title: "Sales", value: "sales" },
          { title: "HR", value: "hr" },
          { title: "Marketing", value: "marketing" },
          { title: "Technical", value: "technical" },
          { title: "Other", value: "other" },
        ],
      },
      initialValue: "general",
    }),

    defineField({
      name: "description",
      title: "Description",
      type: "text",
      description: "Additional information about this contact",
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
      title: "name",
      subtitle: "email",
    },
  },
});
