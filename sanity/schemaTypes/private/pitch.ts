import { defineField, defineType } from "sanity";

/** A random 5-character suffix so pitch links can't be guessed from the company name. */
const suffix = () => Math.random().toString(36).slice(2, 7);

export default defineType({
  name: "pitch",
  title: "Pitch links",
  type: "document",
  description:
    "A private, personalised page at /for/<slug>. You get an email when it is opened.",
  fields: [
    defineField({
      name: "company",
      title: "Company",
      type: "string",
      validation: (R) => R.required().max(120),
    }),
    defineField({
      name: "slug",
      title: "Link",
      type: "slug",
      description:
        "Generated from the company plus a random suffix, so the link can't be guessed.",
      options: {
        source: "company",
        maxLength: 60,
        slugify: (input: string) =>
          `${input
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
            .slice(0, 40)}-${suffix()}`,
      },
      validation: (R) => R.required(),
    }),
    defineField({
      name: "kind",
      title: "Type",
      type: "string",
      options: {
        list: [
          { title: "Job application", value: "job" },
          { title: "Client outreach", value: "client" },
        ],
        layout: "radio",
      },
      initialValue: "job",
      validation: (R) => R.required(),
    }),
    defineField({
      name: "contactName",
      title: "Contact name",
      type: "string",
      description: "Used in the greeting. Optional.",
    }),
    defineField({
      name: "role",
      title: "Role or project",
      type: "string",
      description: "e.g. Senior AI Engineer",
    }),
    defineField({
      name: "description",
      title: "Job description or client need",
      type: "text",
      rows: 12,
      description:
        "Paste the full JD or the client's problem. The page is generated from this.",
      validation: (R) => R.required().min(80).max(8000),
    }),
    defineField({
      name: "headline",
      title: "Headline override",
      type: "string",
      description: "Optional. Leave empty to use the generated headline.",
    }),
    defineField({
      name: "intro",
      title: "Intro override",
      type: "text",
      rows: 3,
      description: "Optional. Leave empty to use the generated intro.",
    }),
    defineField({
      name: "notes",
      title: "Private notes",
      type: "text",
      rows: 3,
      description: "Never shown on the page.",
    }),
    defineField({
      name: "active",
      title: "Link active",
      type: "boolean",
      initialValue: true,
    }),
    defineField({
      name: "expiresAt",
      title: "Expires",
      type: "datetime",
      description: "Optional. The link 404s after this.",
    }),
    defineField({
      name: "generated",
      title: "Generated content",
      type: "text",
      readOnly: true,
      hidden: true,
      description:
        "JSON written by the site. Regenerated when the description changes.",
    }),
    defineField({
      name: "generatedFrom",
      type: "string",
      readOnly: true,
      hidden: true,
    }),
    defineField({
      name: "opens",
      title: "Opens",
      type: "array",
      readOnly: true,
      of: [
        {
          type: "object",
          fields: [
            defineField({ name: "at", type: "datetime" }),
            defineField({ name: "device", type: "string" }),
            defineField({
              name: "visitor",
              type: "string",
              description: "Salted hash of the IP",
            }),
          ],
          preview: { select: { title: "at", subtitle: "device" } },
        },
      ],
    }),
    defineField({
      name: "questions",
      title: "Questions asked to the AI twin",
      type: "array",
      readOnly: true,
      of: [
        {
          type: "object",
          fields: [
            defineField({ name: "at", type: "datetime" }),
            defineField({ name: "text", type: "string" }),
          ],
          preview: { select: { title: "text", subtitle: "at" } },
        },
      ],
    }),
  ],
  preview: {
    select: {
      title: "company",
      subtitle: "role",
      slug: "slug.current",
      active: "active",
    },
    prepare: ({ title, subtitle, slug, active }) => ({
      title: `${active === false ? "⏸ " : ""}${title}`,
      subtitle: [subtitle, slug && `/for/${slug}`].filter(Boolean).join(" · "),
    }),
  },
});
