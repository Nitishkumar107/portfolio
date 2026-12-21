import { defineField, defineType } from "sanity";

/** Leads are written by the site (/api/leads, Cal.com webhook). Editable here for status and notes. */
export default defineType({
  name: "lead",
  title: "Leads",
  type: "document",
  readOnly: false,
  fields: [
    defineField({ name: "name", type: "string", readOnly: true }),
    defineField({ name: "email", type: "string", readOnly: true }),
    defineField({ name: "company", type: "string", readOnly: true }),
    defineField({
      name: "status",
      type: "string",
      options: {
        list: ["new", "contacted", "call-booked", "proposal", "won", "lost"],
      },
    }),
    defineField({
      name: "notes",
      title: "Private notes",
      type: "text",
      rows: 3,
    }),
    defineField({
      name: "score",
      type: "number",
      readOnly: true,
      description: "budget × fit × urgency",
    }),
    defineField({ name: "source", type: "string", readOnly: true }),
    defineField({ name: "message", type: "text", readOnly: true }),
    defineField({
      name: "brief",
      type: "object",
      readOnly: true,
      options: { collapsed: true },
      fields: [
        defineField({ name: "title", type: "string" }),
        defineField({ name: "summary", type: "text" }),
        defineField({ name: "deployment", type: "string" }),
      ],
    }),
    defineField({
      name: "estimate",
      type: "object",
      readOnly: true,
      fields: [
        defineField({ name: "low", type: "number" }),
        defineField({ name: "high", type: "number" }),
        defineField({ name: "currency", type: "string" }),
        defineField({ name: "custom", type: "boolean" }),
      ],
    }),
    defineField({
      name: "bookings",
      type: "array",
      readOnly: true,
      of: [
        {
          type: "object",
          fields: [
            defineField({ name: "uid", type: "string" }),
            defineField({ name: "start", type: "datetime" }),
            defineField({ name: "end", type: "datetime" }),
            defineField({ name: "title", type: "string" }),
            defineField({ name: "status", type: "string" }),
          ],
        },
      ],
    }),
    defineField({
      name: "pitch",
      type: "string",
      readOnly: true,
      description: "Pitch link slug, if the lead came from one",
    }),
    defineField({
      name: "ipHash",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
  ],
  orderings: [
    {
      title: "Newest",
      name: "newest",
      by: [{ field: "_createdAt", direction: "desc" }],
    },
  ],
  preview: {
    select: {
      title: "name",
      company: "company",
      status: "status",
      score: "score",
    },
    prepare: ({ title, company, status, score }) => ({
      title: `${title}${company ? ` · ${company}` : ""}`,
      subtitle: `${status ?? "new"} · score ${score ?? 0}`,
    }),
  },
});
