import { defineField, defineType } from "sanity";

export default defineType({
  name: "siteSettings",
  title: "Site Settings",
  type: "document",
  fields: [
    defineField({
      name: "siteTitle",
      title: "Site Title",
      type: "string",
      validation: (Rule) => Rule.required(),
      description: "The main title of your website",
    }),
    defineField({
      name: "siteDescription",
      title: "Site Description",
      type: "text",
      validation: (Rule) => Rule.required(),
      description: "A brief description of your website for SEO purposes",
    }),
    defineField({
      name: "siteKeywords",
      title: "Site Keywords",
      type: "array",
      of: [{ type: "string" }],
      options: {
        list: [
          { title: "Technology", value: "technology" },
          { title: "Web Development", value: "web development" },
          { title: "Design", value: "design" },
          { title: "Digital Marketing", value: "digital marketing" },
          { title: "Business", value: "business" },
        ],
      },
      description: "Keywords for SEO optimization",
    }),
    defineField({
      name: "logo",
      title: "Logo",
      type: "image",
      validation: (Rule) => Rule.required(),
      description: "Main logo for the website",
    }),
    defineField({
      name: "favicon",
      title: "Favicon",
      type: "image",
      description: "Favicon for the website (16x16, 32x32, 192x192)",
    }),
    defineField({
      name: "primaryColor",
      title: "Primary Color",
      type: "string",
      description:
        "Primary color used throughout the website (hex, e.g. #ffffff)",
    }),
    defineField({
      name: "secondaryColor",
      title: "Secondary Color",
      type: "string",
      description:
        "Secondary color used throughout the website (hex, e.g. #000000)",
    }),
    defineField({
      name: "socialLinks",
      title: "Social Media Links",
      type: "array",
      of: [
        {
          type: "object",
          fields: [
            defineField({
              name: "platform",
              title: "Platform",
              type: "string",
              options: {
                list: [
                  { title: "Facebook", value: "facebook" },
                  { title: "Twitter", value: "twitter" },
                  { title: "Instagram", value: "instagram" },
                  { title: "LinkedIn", value: "linkedin" },
                  { title: "GitHub", value: "github" },
                  { title: "YouTube", value: "youtube" },
                  { title: "Pinterest", value: "pinterest" },
                  { title: "TikTok", value: "tiktok" },
                ],
              },
              description: "Select the social media platform",
            }),
            defineField({
              name: "url",
              title: "URL",
              type: "url",
              validation: (Rule) =>
                Rule.uri({
                  allowRelative: false,
                  scheme: ["http", "https"],
                }),
              description: "Full URL to the social media profile",
            }),
          ],
        },
      ],
      description: "Links to your social media profiles",
    }),
    defineField({
      name: "contactInfo",
      title: "Contact Information",
      type: "object",
      fields: [
        defineField({
          name: "email",
          title: "Email",
          type: "string",
          validation: (Rule) => Rule.email(),
          description: "Contact email address",
        }),
        defineField({
          name: "phone",
          title: "Phone",
          type: "string",
          description: "Contact phone number",
        }),
        defineField({
          name: "address",
          title: "Address",
          type: "text",
          description: "Physical address",
        }),
      ],
      description: "Contact information for the website",
    }),
    defineField({
      name: "analytics",
      title: "Analytics",
      type: "object",
      fields: [
        defineField({
          name: "googleAnalyticsId",
          title: "Google Analytics ID",
          type: "string",
          description: "GA4 Measurement ID (e.g., G-XXXXXXXXXX)",
        }),
        defineField({
          name: "facebookPixelId",
          title: "Facebook Pixel ID",
          type: "string",
          description: "Facebook Pixel ID",
        }),
      ],
      description: "Analytics tracking codes",
    }),
    defineField({
      name: "seoSettings",
      title: "SEO Settings",
      type: "object",
      fields: [
        defineField({
          name: "ogImage",
          title: "Open Graph Image",
          type: "image",
          description: "Image used for social media sharing (1200x630px)",
        }),
        defineField({
          name: "twitterCard",
          title: "Twitter Card",
          type: "string",
          options: {
            list: [
              { title: "Summary", value: "summary" },
              { title: "Summary Large Image", value: "summary_large_image" },
              { title: "App", value: "app" },
              { title: "Player", value: "player" },
            ],
          },
          description: "Twitter card type",
        }),
      ],
      description: "SEO and social media sharing settings",
    }),
    defineField({
      name: "footerSettings",
      title: "Footer Settings",
      type: "object",
      fields: [
        defineField({
          name: "copyrightText",
          title: "Copyright Text",
          type: "string",
          description: "Copyright text to display in footer",
        }),
        defineField({
          name: "footerLinks",
          title: "Footer Links",
          type: "array",
          of: [
            {
              type: "object",
              fields: [
                defineField({
                  name: "title",
                  title: "Link Title",
                  type: "string",
                }),
                defineField({
                  name: "url",
                  title: "Link URL",
                  type: "url",
                  validation: (Rule) =>
                    Rule.uri({
                      allowRelative: true,
                      scheme: ["http", "https", "mailto", "tel"],
                    }),
                }),
              ],
            },
          ],
          description: "Links to display in footer",
        }),
      ],
      description: "Footer configuration settings",
    }),
    defineField({
      name: "status",
      title: "Status",
      type: "string",
      options: {
        list: [
          { title: "Active", value: "active" },
          { title: "Maintenance", value: "maintenance" },
        ],
      },
      initialValue: "active",
      description: "Current status of the website",
    }),
  ],
  preview: {
    prepare() {
      return {
        title: "Site Settings",
      };
    },
  },
});
