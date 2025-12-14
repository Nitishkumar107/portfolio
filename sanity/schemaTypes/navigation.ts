import { defineField, defineType } from "sanity";

export default defineType({
  name: "navigation",
  title: "Navigation",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Navigation Title",
      type: "string",
      validation: (Rule) => Rule.required(),
      description:
        "Title of the navigation menu (e.g., 'Main Navigation', 'Footer Menu')",
    }),
    defineField({
      name: "slug",
      title: "Slug",
      type: "slug",
      options: {
        source: "title",
        maxLength: 96,
      },
      validation: (Rule) => Rule.required(),
      description: "URL slug for the navigation menu",
    }),
    defineField({
      name: "items",
      title: "Navigation Items",
      type: "array",
      of: [
        {
          type: "object",
          fields: [
            defineField({
              name: "title",
              title: "Menu Item Title",
              type: "string",
              validation: (Rule) => Rule.required(),
              description: "Display text for the menu item",
            }),
            defineField({
              name: "slug",
              title: "Menu Item Slug",
              type: "slug",
              options: {
                source: "title",
                maxLength: 96,
              },
              description: "URL slug for this menu item",
            }),
            defineField({
              name: "url",
              title: "External URL",
              type: "url",
              description: "External URL (if different from slug)",
            }),
            defineField({
              name: "page",
              title: "Internal Page",
              type: "reference",
              to: [{ type: "page" }],
              description: "Internal page reference (if different from slug)",
            }),
            defineField({
              name: "external",
              title: "External Link",
              type: "boolean",
              description: "Whether this is an external link",
            }),
            defineField({
              name: "newTab",
              title: "Open in New Tab",
              type: "boolean",
              description: "Open link in new tab/window",
            }),
            defineField({
              name: "showInMenu",
              title: "Show in Menu",
              type: "boolean",
              initialValue: true,
              description: "Whether to display this item in the navigation",
            }),
            defineField({
              name: "menuIcon",
              title: "Menu Icon",
              type: "image",
              description: "Icon to display next to menu item (optional)",
            }),
            defineField({
              name: "subItems",
              title: "Sub Menu Items",
              type: "array",
              of: [
                {
                  type: "object",
                  fields: [
                    defineField({
                      name: "title",
                      title: "Sub Menu Title",
                      type: "string",
                      validation: (Rule) => Rule.required(),
                    }),
                    defineField({
                      name: "slug",
                      title: "Sub Menu Slug",
                      type: "slug",
                      options: {
                        source: "title",
                        maxLength: 96,
                      },
                    }),
                    defineField({
                      name: "url",
                      title: "External URL",
                      type: "url",
                    }),
                    defineField({
                      name: "page",
                      title: "Internal Page",
                      type: "reference",
                      to: [{ type: "page" }],
                    }),
                    defineField({
                      name: "external",
                      title: "External Link",
                      type: "boolean",
                    }),
                    defineField({
                      name: "newTab",
                      title: "Open in New Tab",
                      type: "boolean",
                    }),
                  ],
                },
              ],
              description: "Nested menu items for dropdown menus",
            }),
          ],
        },
      ],
      description: "List of navigation items",
    }),
    defineField({
      name: "status",
      title: "Status",
      type: "string",
      options: {
        list: [
          { title: "Active", value: "active" },
          { title: "Inactive", value: "inactive" },
        ],
      },
      initialValue: "active",
      description: "Whether this navigation menu is active",
    }),
    defineField({
      name: "position",
      title: "Position",
      type: "string",
      options: {
        list: [
          { title: "Header", value: "header" },
          { title: "Footer", value: "footer" },
          { title: "Sidebar", value: "sidebar" },
          { title: "Mobile", value: "mobile" },
        ],
      },
      description: "Where this navigation appears on the site",
    }),
    defineField({
      name: "description",
      title: "Description",
      type: "text",
      description: "Description of this navigation menu for admin reference",
    }),
  ],
  preview: {
    select: {
      title: "title",
      status: "status",
      position: "position",
    },
    prepare(selection) {
      const { title, status, position } = selection;
      return {
        title: title || "Navigation Menu",
        subtitle: `${position || "Unknown"} • ${status || "Unknown"}`,
      };
    },
  },
});
