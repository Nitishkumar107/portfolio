"use server";

import { ElevenLabsClient } from "elevenlabs";

export async function getSignedUrl() {
  const client = new ElevenLabsClient({
    apiKey: process.env.API_KEY_ELEVENLABS,
  });

  try {
    const response = await client.conversationalAi.getSignedUrl({
      agent_id: process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID!,
    });

    return { signedUrl: response.signed_url };
  } catch (error) {
    console.error("Error generating signed URL:", error);
    throw new Error("Failed to generate signed URL");
  }
}
