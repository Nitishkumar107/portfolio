import { defineArrayMember, defineField, defineType } from "sanity";

// Keep in sync with SECTION_REGISTRY in components/sections/registry.tsx
export const SECTION_OPTIONS = [
  { title: "Hero", value: "hero" },
  { title: "About", value: "about" },
  { title: "Services", value: "services" },
  { title: "Projects", value: "projects" },
  { title: "Work Experience", value: "experience" },
  { title: "Skills", value: "skills" },
  { title: "Testimonials", value: "testimonials" },
  { title: "Achievements", value: "achievements" },
  { title: "Certifications", value: "certifications" },
  { title: "Education", value: "education" },
  { title: "Open Source", value: "openSource" },
  { title: "Contributions", value: "contributions" },
  { title: "Speaking", value: "speaking" },
  { title: "Mentorship", value: "mentorship" },
  { title: "Blog", value: "blog" },
  { title: "Contact", value: "contact" },
];

export default defineType({
  name: "homePage",
  title: "Home Page Layout",
  type: "document",
  fields: [
    defineField({
      name: "sections",
      title: "Sections",
      description:
        "Drag to reorder. Turn off to hide a section. If this document is empty, the default order is used.",
      type: "array",
      of: [
        defineArrayMember({
          type: "object",
          name: "homeSection",
          fields: [
            defineField({
              name: "section",
              title: "Section",
              type: "string",
              options: { list: SECTION_OPTIONS },
              validation: (Rule) => Rule.required(),
            }),
            defineField({
              name: "enabled",
              title: "Show on homepage",
              type: "boolean",
              initialValue: true,
            }),
          ],
          preview: {
            select: { section: "section", enabled: "enabled" },
            prepare({ section, enabled }) {
              const label =
                SECTION_OPTIONS.find((o) => o.value === section)?.title ??
                section;
              return {
                title: label,
                subtitle: enabled === false ? "Hidden" : "Visible",
              };
            },
          },
        }),
      ],
      validation: (Rule) =>
        Rule.custom((sections?: { section?: string }[]) => {
          if (!sections) return true;
          const seen = new Set<string>();
          for (const s of sections) {
            if (s.section && seen.has(s.section)) {
              return `"${s.section}" is listed twice`;
            }
            if (s.section) seen.add(s.section);
          }
          return true;
        }),
    }),
  ],
  preview: {
    prepare: () => ({ title: "Home Page Layout" }),
  },
});
