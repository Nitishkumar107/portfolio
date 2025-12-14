import { defineField, defineType } from "sanity";

export default defineType({
  name: "education",
  title: "Education",
  type: "document",
  fields: [
    defineField({
      name: "institution",
      title: "Institution Name",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "degree",
      title: "Degree",
      type: "string",
      description: "E.g., 'Bachelor of Science', 'Master of Computer Science'",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "fieldOfStudy",
      title: "Field of Study",
      type: "string",
      description: "E.g., 'Computer Science', 'Software Engineering'",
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
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "grade",
      title: "Grade/GPA",
      type: "string",
      description: "E.g., '3.8/4.0', 'First Class', 'Distinction'",
    }),

    defineField({
      name: "description",
      title: "Description",
      type: "text",
      description: "Additional details about your education",
    }),

    defineField({
      name: "current",
      title: "Current Education",
      type: "boolean",
      initialValue: false,
    }),
  ],
  preview: {
    select: {
      title: "degree",
      subtitle: "institution",
    },
  },
});
