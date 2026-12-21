import { defineField, defineType } from "sanity";

export default defineType({
  name: "openSource",
  title: "Open Source Project",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),
    defineField({ name: "repoUrl", title: "Repository URL", type: "url" }),
    defineField({ name: "description", title: "Description", type: "text" }),
  ],
});
