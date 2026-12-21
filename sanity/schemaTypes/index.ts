import type { SchemaTypeDefinition } from "sanity";
import achievement from "./achievement";
import article from "./article";
import author from "./author";
import blog from "./blogPost";
import category from "./category";
import certification from "./certification";
import contact from "./contact";
import contribution from "./contribution";
import education from "./education";
import experience from "./experience";
import homePage from "./homePage";
import mentorship from "./mentorship";
import navigation from "./navigation";
import openSource from "./openSource";
import page from "./page";
import profile from "./profile";
import project from "./project";
import service from "./service";
import siteSettings from "./siteSettings";
import skill from "./skill";
import socialMedia from "./socialMedia";
import speaking from "./speaking";
import testimonial from "./testimonial";

export const schema: { types: SchemaTypeDefinition[] } = {
  types: [
    project,
    profile,
    experience,
    education,
    skill,
    testimonial,
    certification,
    achievement,
    blog,
    service,
    contact,
    siteSettings,
    homePage,
    navigation,
    author,
    category,
    page,
    article,
    speaking,
    contribution,
    socialMedia,
    openSource,
    mentorship,
  ],
};
