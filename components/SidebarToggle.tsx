"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import { MessageSquare, Sparkles } from "lucide-react";
import { useSidebar } from "./ui/sidebar";

function SidebarToggle() {
  const { toggleSidebar, open, isMobile, openMobile } = useSidebar();
  const { isSignedIn: isSignIn } = useUser();

  const isSidebarOpen = isMobile ? openMobile : open;

  if (isSidebarOpen) return null;

  const buttonStyle = `relative w-16 h-16 rounded-full bg-gradient-to-br from-violet-500 to-blue-500
    dark:from-violet-600 dark:via-purple-600 dark:to-fuchsia-600
    shadow-[0_0_40px_rgba(168,85,247,0.6)]
    hover:shadow-[0_0_40px_rgba(168,85,247,0.8)]
    transition-all duration-300 ease-in-out
    hover:scale-110 hover:rotate-12
    flex items-center justify-center
    `;

  return (
    <div className="fixed bottom-6 right-6 z-50 group">
      {/**Animated rings */}
      <div
        className="absolute inset-0 rounded-full bg-gradient-to-br from-violet-500 to-blue-500
            to-fuchsia-500 opacity-20 blur-2xl animate-ping [animation-duration: 2s]"
      />

      <div
        className="absolute inset-0 rounded-full bg-gradient-to-br from-purple-500 to-blue-500
            to-fuchsia-500 opacity-20 blur-2xl animate-ping [animation-duration: 3s]"
      />

      {/** sparkle badge */}
      <div className="absolute -top-1 -right-6 z-10">
        <div
          className="h-6 w-6 rounded-full bg-gradient-to-br from-amber-400 to-orange-400
                shadow-lg flex items-center justify-center animate-bounce [animation-duration:2s]"
        >
          <Sparkles className="h-4 w-4 text-white" />
        </div>
      </div>
      {/** Tooltip */}
      <div
        className="absolute bottom-full right-0 mb-2 px-3 py-1.5 rounded-lg bg-white/90
            dark:bg-black/90 backdrop-blur-xl border border-white/40 dark:border-white/20
            text-sm font-medium text-neutral-800 dark:text-neutral-200 whitespace-nowrap
            opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100
            group-hover:translate-y-2 transition-all duration-300 pointer-events-none
            shadow-[0_8px_32px_0_rgba(0,0,0,0.2)]
            "
      >
        Chat/Call with My AI Twin
        {/** Tooltip arrow */}
        <div
          className="absolute -bottom-1 right-6 w-2 h-2 rotate-45 bg-white/90 dark:bg-black/90
             border-r border-b border-white/40 dark:border-white/20
             "
        />
      </div>
      {isSignIn ? (
        <button
          type="button"
          onClick={toggleSidebar}
          className={buttonStyle}
          aria-label="Chat with My AI Twin"
        >
          <MessageSquare className="h-7 w-7 text-white transition-transform group-hover:scale-110" />
        </button>
      ) : (
        <SignInButton mode="modal">
          <button
            type="button"
            className={buttonStyle}
            aria-label="Sign In to chat with My AI Twin"
          >
            <MessageSquare className="h-7 w-7 text-white transition-transform group-hover:scale-110" />
          </button>
        </SignInButton>
      )}
    </div>
  );
}
export default SidebarToggle;
