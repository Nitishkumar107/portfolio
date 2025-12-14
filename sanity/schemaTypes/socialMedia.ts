import { defineField, defineType } from "sanity";

export default defineType({
  name: "socialMedia",
  title: "Social Media",
  type: "document",
  fields: [
    defineField({ name: "platform", title: "Platform", type: "string" }),
    defineField({ name: "handle", title: "Handle/Username", type: "string" }),
    defineField({ name: "url", title: "URL", type: "url" }),
  ],
});
