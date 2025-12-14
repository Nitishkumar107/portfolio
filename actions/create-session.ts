"use server";

import { WORKFLOW_ID } from "@/lib/config";
import { currentUser } from "@clerk/nextjs/server";
import crypto from "crypto";

export async function createSession() {
  try {
    let user;
    try {
      user = await currentUser();
    } catch (e) {
      console.error("Error fetching current user:", e);
    }

    const userId = user?.id || `guest-${crypto.randomUUID()}`;
    const userInfo = {
      id: userId,
      name: user?.firstName || "Guest",
      avatar: user?.imageUrl || undefined,
    };

    console.log("Creating ChatKit session with user:", userInfo);

    if (!process.env.OPENAI_API_KEY) {
      console.error("OPENAI_API_KEY is missing!");
      throw new Error("OPENAI_API_KEY is missing");
    }

    const payload = {
      workflow: { id: WORKFLOW_ID },
      user: JSON.stringify(userInfo),
    };

    console.log("Sending payload to OpenAI:", JSON.stringify(payload));

    const response = await fetch("https://api.openai.com/v1/chatkit/sessions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "OpenAI-Beta": "chatkit_beta=v1",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(
        `Failed to create session: ${response.status} ${response.statusText}`,
        text,
      );
      throw new Error(
        `Failed to create session: ${response.statusText} - ${text}`,
      );
    }

    const data = await response.json();
    console.log("ChatKit session created successfully");
    return data.client_secret;
  } catch (error) {
    console.error("Error creating Chatkit session:", error);
    throw error;
  }
}
