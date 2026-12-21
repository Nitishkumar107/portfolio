import type { SchemaTypeDefinition } from "sanity";
import lead from "./lead";
import pitch from "./pitch";

/** Types that live only in the private leads dataset (never in the public content dataset). */
export const privateSchema: { types: SchemaTypeDefinition[] } = {
  types: [pitch, lead],
};
