import { defineField, defineType } from "sanity";

export default defineType({
  name: "certification",
  title: "Certifications",
  type: "document",
  fields: [
    defineField({
      name: "title",
      title: "Certification Title",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "issuer",
      title: "Issuer/Organization",
      type: "string",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "issueDate",
      title: "Issue Date",
      type: "date",
      validation: (Rule) => Rule.required(),
    }),

    defineField({
      name: "expirationDate",
      title: "Expiration Date",
      type: "date",
      description: "Leave blank if certification doesn't expire",
    }),

    defineField({
      name: "credentialId",
      title: "Credential ID",
      type: "string",
      description: "Certificate number or reference ID",
    }),

    defineField({
      name: "credentialUrl",
      title: "Credential URL",
      type: "url",
      description: "Link to verify the certification",
    }),

    defineField({
      name: "description",
      title: "Description",
      type: "text",
      description: "Details about the certification and its relevance",
    }),

    defineField({
      name: "certificationImage",
      title: "Certification Image",
      type: "image",
      description: "Upload the certification image or badge",
    }),
  ],
  preview: {
    select: {
      title: "title",
      subtitle: "issuer",
      media: "certificationImage",
    },
  },
});
