import {
  AsteriskIcon,
  BookIcon,
  BugIcon,
  CaseIcon,
  CogIcon,
  CommentIcon,
  DocumentIcon,
  GithubIcon,
  InlineIcon,
  MicrophoneIcon,
  ProjectsIcon,
  RocketIcon,
  ShareIcon,
  StarIcon,
  TagIcon,
  UserIcon,
  UsersIcon,
} from "@sanity/icons";
import type { StructureResolver } from "sanity/structure";

// https://www.sanity.io/docs/structure-builder-cheat-sheet
export const structure: StructureResolver = (S) =>
  S.list()
    .title("Content")
    .items([
      // Profile (singleton)
      S.listItem()
        .title("profile")
        .icon(UserIcon)
        .child(
          S.document().schemaType("profile").documentId("singleton-profile"),
        ),

      S.divider(),

      // Portfolio Section
      S.listItem()
        .title("Portfolio")
        .icon(RocketIcon)
        .child(
          S.list()
            .title("Portfolio Content")
            .items([
              S.listItem()
                .title("Projects")
                .icon(ProjectsIcon)
                .schemaType("project")
                .child(S.documentTypeList("project").title("Projects")),

              S.listItem()
                .title("Skills")
                .icon(AsteriskIcon)
                .schemaType("skill")
                .child(S.documentTypeList("skill").title("Skills")),

              S.listItem()
                .title("Services")
                .icon(TagIcon)
                .schemaType("service")
                .child(S.documentTypeList("service").title("Services")),
            ]),
        ),
      S.divider(),

      // Professional Background
      S.listItem()
        .title("Professional Background")
        .icon(StarIcon)
        .child(
          S.list()
            .title("Professional Background ")
            .items([
              S.listItem()
                .title("Work Experience")
                .icon(CommentIcon)
                .schemaType("experience")
                .child(S.documentTypeList("experience").title("Experience")),

              S.listItem()
                .title("Education")
                .icon(BookIcon)
                .schemaType("education")
                .child(S.documentTypeList("education").title("Education")),

              S.listItem()
                .title("Certifications")
                .icon(CaseIcon)
                .schemaType("certification")
                .child(
                  S.documentTypeList("certification").title("Certifications"),
                ),

              S.listItem()
                .title("Achievements & Awards")
                .icon(StarIcon)
                .schemaType("achievement")
                .child(
                  S.documentTypeList("achievement").title(
                    "Achievements & Awards",
                  ),
                ),
            ]),
        ),

      S.divider(),

      // Content & Community
      S.listItem()
        .title("Content & Community")
        .icon(UserIcon)
        .child(
          S.list()
            .title("Content & Community")
            .items([
              S.listItem()
                .title("Blog Posts")
                .icon(BugIcon)
                .schemaType("blog")
                .child(S.documentTypeList("blog").title("Blog Posts")),

              S.listItem()
                .title("Articles")
                .icon(DocumentIcon)
                .schemaType("article")
                .child(S.documentTypeList("article").title("Articles")),

              S.listItem()
                .title("Speaking Engagements")
                .icon(MicrophoneIcon)
                .schemaType("speaking")
                .child(
                  S.documentTypeList("speaking").title("Speaking Engagements"),
                ),

              S.listItem()
                .title("Community Contributions")
                .icon(UsersIcon)
                .schemaType("contribution")
                .child(
                  S.documentTypeList("contribution").title(
                    "Community Contributions",
                  ),
                ),

              S.listItem()
                .title("Social Media Presence")
                .icon(ShareIcon)
                .schemaType("socialMedia")
                .child(
                  S.documentTypeList("socialMedia").title(
                    "Social Media Presence",
                  ),
                ),

              S.listItem()
                .title("Open Source Projects")
                .icon(GithubIcon)
                .schemaType("openSource")
                .child(
                  S.documentTypeList("openSource").title(
                    "Open Source Projects",
                  ),
                ),

              S.listItem()
                .title("Mentorship Programs")
                .icon(UserIcon)
                .schemaType("mentorship")
                .child(
                  S.documentTypeList("mentorship").title("Mentorship Programs"),
                ),
            ]),
        ),
      S.divider(),

      // Contact Form Submissions
      S.listItem()
        .title("Contact Form Submission")
        .icon(InlineIcon)
        .child(
          S.list()
            .title("Contact Form Submission")
            .items([
              S.listItem()
                .title("New Submission")
                .icon(InlineIcon)
                .child(
                  S.documentTypeList("contact")
                    .title("New Submissions")
                    .filter('_type == "contact" && status == "new"'),
                ),

              S.listItem()
                .title("Archived")
                .icon(InlineIcon)
                .child(
                  S.documentTypeList("contact")
                    .title("Archived Submissions")
                    .filter('_type == "contact" &&  status == "archived"'),
                ),
            ]),
        ),
      S.divider(),

      // Navigation
      S.listItem()
        .title("Navigation Links")
        .icon(DocumentIcon)
        .schemaType("navigation")
        .child(S.documentTypeList("navigation").title("Navigation")),

      S.divider(),

      // Home page layout (Singleton): section order and visibility
      S.listItem()
        .title("Home Page Layout")
        .icon(DocumentIcon)
        .child(
          S.document().schemaType("homePage").documentId("singleton-homePage"),
        ),

      // Site Setting (Singleton)
      S.listItem()
        .title("Site Settings")
        .icon(CogIcon)
        .child(
          S.document()
            .schemaType("siteSettings")
            .documentId("singleton-siteSettings"),
        ),
    ]);
