import { defineField, defineType } from "sanity";

export default defineType({
  name: "mentorship",
  title: "Mentorship Program",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),
    defineField({ name: "description", title: "Description", type: "text" }),
    defineField({ name: "link", title: "Apply Link", type: "url" }),
  ],
});
