import { defineField, defineType } from "sanity";
import { bulletsQuality } from "../lib/quality";

export default defineType({
  name: "experience",
  title: "Work Experience",
  type: "document",
  fields: [
    defineField({
      name: "company",
      title: "Company Name",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "position",
      title: "Position/Role",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "employmentType",
      title: "Employment Type",
      type: "string",
      options: {
        list: [
          { title: "Full-time", value: "full-time" },
          { title: "Part-time", value: "part-time" },
          { title: "Contract", value: "contract" },
          { title: "Freelance", value: "freelance" },
          { title: "Internship", value: "internship" },
        ],
      },
    }),
    defineField({
      name: "roleType",
      title: "Role type",
      type: "string",
      options: {
        list: [
          { title: "Employee", value: "employee" },
          { title: "Founder / Co-founder", value: "founder" },
          { title: "Consultant / Contractor", value: "consultant" },
        ],
        layout: "radio",
      },
      initialValue: "employee",
    }),
    defineField({
      name: "location",
      title: "Location",
      type: "string",
      description: "City, state or 'Remote'",
    }),
    defineField({
      name: "startDate",
      title: "Start Date",
      type: "date",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "endDate",
      title: "End Date",
      type: "date",
      description: "Leave blank if current position",
    }),

    defineField({
      name: "current",
      title: "Current Position",
      type: "boolean",
      initialValue: false,
    }),

    defineField({
      name: "description",
      title: "Description",
      type: "array",
      of: [{ type: "block" }],
      description: "Detailed job responsibilities and achievements",
    }),

    defineField({
      name: "responsibilities",
      title: "Key Responsibilities",
      type: "array",
      of: [
        {
          type: "string",
        },
      ],
      description: "What you owned day to day",
      validation: (Rule) =>
        Rule.custom((items?: string[]) => bulletsQuality(items)).warning(),
    }),

    defineField({
      name: "achievements",
      title: "Key Achievements",
      type: "array",
      of: [{ type: "string" }],
      description: "Quantifiable accomplishments: each one should contain a number",
      validation: (Rule) =>
        Rule.custom((items?: string[]) =>
          bulletsQuality(items, { requireMetric: true }),
        ).warning(),
    }),

    defineField({
      name: "technologies",
      title: "Technologies Used",
      type: "array",
      of: [{ type: "reference", to: [{ type: "skill" }] }],
    }),

    defineField({
      name: "aiNotes",
      title: "Private notes for the AI twin",
      type: "text",
      rows: 8,
      description:
        "Never shown on the site. Context the AI twin uses for deep questions about this role.",
    }),

    defineField({
      name: "companyLogo",
      title: "Company Logo",
      type: "image",
      description: "Upload company logo",
    }),
  ],
  preview: {
    select: {
      title: "position",
      subtitle: "company",
      media: "companyLogo",
    },
  },
});
