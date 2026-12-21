"use client";

/**
 * Sanity Studio mounted at /studio (app/(sanity)/studio/[[...tool]]/page.tsx).
 *
 * Two workspaces:
 * - Content (/studio/content): the public "production" dataset that the site renders.
 * - Private (/studio/private): pitch links and leads, in a private dataset that is never
 *   readable without a token.
 */

import { LockIcon, RocketIcon } from "@sanity/icons";
import { visionTool } from "@sanity/vision";
import { defineConfig } from "sanity";
import { presentationTool } from "sanity/presentation";
import { structureTool } from "sanity/structure";
import {
  AI_ACTION_TYPES,
  AskTwinAction,
  DraftWithAiAction,
} from "./sanity/actions/aiActions";
import { apiVersion, dataset, projectId } from "./sanity/env";
import { schema } from "./sanity/schemaTypes";
import { privateSchema } from "./sanity/schemaTypes/private";
import { structure } from "./sanity/structure-builder";

const leadsDataset = process.env.NEXT_PUBLIC_LEADS_DATASET || "leads";

export default defineConfig([
  {
    name: "content",
    basePath: "/studio/content",
    projectId,
    dataset,
    title: "Portfolio content",
    subtitle: "Public site content",
    icon: RocketIcon,
    schema,
    document: {
      // Local-AI helpers on projects and experience (owner only, see /api/studio/*)
      actions: (prev, { schemaType }) =>
        AI_ACTION_TYPES.has(schemaType)
          ? [...prev, DraftWithAiAction, AskTwinAction]
          : prev,
    },
    plugins: [
      structureTool({ structure, title: "Content" }),
      // Vision is for querying with GROQ from inside the Studio
      visionTool({ defaultApiVersion: apiVersion, title: "GROQ" }),
      presentationTool({
        previewUrl: {
          draftMode: {
            enable: "/api/draft-mode/enable",
          },
        },
      }),
    ],
  },
  {
    name: "private",
    basePath: "/studio/private",
    projectId,
    dataset: leadsDataset,
    title: "Pitches and leads",
    subtitle: `Private dataset "${leadsDataset}"`,
    icon: LockIcon,
    schema: privateSchema,
    plugins: [structureTool({ title: "Private" })],
  },
]);
