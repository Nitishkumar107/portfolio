"use client";

import { Mic } from "lucide-react";
import { useEffect, useState } from "react";
import { VoiceCallDialog } from "./VoiceCallDialog";

/** Hero call-to-action: opens a live voice call with the local AI twin. */
export function VoiceCallButton({ firstName }: { firstName?: string | null }) {
  const [open, setOpen] = useState(false);
  const [voice, setVoice] = useState<"ready" | "busy" | "off" | "checking">(
    "checking",
  );

  useEffect(() => {
    fetch("/api/ai/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { voice?: "ready" | "busy" | "off" }) =>
        setVoice(d.voice ?? "off"),
      )
      .catch(() => setVoice("off"));
  }, []);

  const label =
    voice === "off"
      ? "Voice twin offline"
      : voice === "busy"
        ? "Voice lines busy"
        : "Talk to my AI twin";

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={voice === "off"}
        className="inline-flex items-center gap-2 rounded-full border border-primary px-6 py-4 font-medium text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Mic className="h-5 w-5" />
        {label}
      </button>
      <VoiceCallDialog
        open={open}
        onOpenChange={setOpen}
        firstName={firstName}
      />
    </>
  );
}
