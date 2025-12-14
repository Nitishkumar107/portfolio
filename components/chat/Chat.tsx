"use client";

import { CHAT_PROFILE_QUERYResult } from "@/sanity.types";
import React from "react";
import { ChatKit, useChatKit } from "@openai/chatkit-react";
import { createSession } from "@/actions/create-session";
import { useSidebar } from "../ui/sidebar";

function Chat({ profile }: { profile: CHAT_PROFILE_QUERYResult | null }) {
  const { toggleSidebar } = useSidebar();

  const getGreeting = () => {
    if (!profile?.firstName) {
      return "Hi there! Ask me anything about my work experience, skills, services, projects, and more!";
    }
    // The .filter(Boolean) removes values form the array, so it the first name or last name not set, it will be removed
    const fullName = [profile.firstName, profile.lastName]
      .filter(Boolean)
      .join(" ");
    return `Hi ${fullName}, Ask me anything about my work experience, skills, services, projects, and more!`;
  };

  const { control } = useChatKit({
    api: {
      async getClientSecret() {
        // called on initial load and when session needs refresh, we dont actall use the existing secres as userId si managed by clerk
        return await createSession();
      },
    },
    // https://chatkit.studio/playground
    header: {
      title: {
        text: `Chat with ${profile?.firstName || "me"}`,
      },
      rightAction: {
        icon: "collapse-right",
        onClick: () => {
          toggleSidebar();
        },
      },
    },
    startScreen: {
      greeting: getGreeting(),
      prompts: [
        {
          icon: "suitcase",
          label: "what's your experience?",
          prompt:
            "Tell me about your professional experience and previous roles",
        },
        {
          icon: "square-code",
          label: "what skills do you have?",
          prompt:
            "what technologies and programming languages do you specialize in?",
        },
        {
          icon: "cube",
          label: "what have you built?",
          prompt: "Show me some of your most impressive projects",
        },
        {
          icon: "profile",
          label: "who are you?",
          prompt: "Tell me more about yourself and your background",
        },
      ],
    },
    composer: {
      placeholder: "Message to my AI twin",
      attachments: {
        enabled: true,
      },
      models: [
        {
          id: "crisp",
          label: "Crisp",
          description: "Concise and to the point",
        },
        {
          id: "clear",
          label: "Clear",
          description: "Focused and helpful",
        },
        {
          id: "chatty",
          label: "Chatty",
          description: "Conversational and companionable",
        },
      ],
    },

    disclaimer: {
      text: "Disclaimer: This is my AI-powered twin. It may not be 100% accurate and should be verified for accuracy.",
    },
  });

  return <ChatKit control={control} className="flex-1 w-full z-50" />;
}

export default Chat;
