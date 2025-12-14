import { defineField, defineType } from "sanity";

export default defineType({
  name: "speaking",
  title: "Speaking Engagement",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),
    defineField({ name: "event", title: "Event", type: "string" }),
    defineField({ name: "date", title: "Date", type: "date" }),
    defineField({ name: "description", title: "Description", type: "text" }),
  ],
});
