"use client";

import { MessageCircle } from "lucide-react";
import { OPEN_AI_TWIN_EVENT } from "@/components/SidebarToggle";

export function AskTwinButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_AI_TWIN_EVENT))}
      className="inline-flex items-center gap-2 rounded-xl border px-5 py-2.5 font-medium hover:border-primary"
    >
      <MessageCircle className="h-4 w-4" /> {label}
    </button>
  );
}
