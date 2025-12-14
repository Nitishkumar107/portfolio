import { defineField, defineType } from "sanity";

export default defineType({
  name: "contribution",
  title: "Community Contribution",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),
    defineField({ name: "description", title: "Description", type: "text" }),
    defineField({ name: "link", title: "Link", type: "url" }),
  ],
});
