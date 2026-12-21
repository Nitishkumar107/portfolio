"use client";

import { Check, Copy, Plug } from "lucide-react";
import { useState } from "react";

function CopyBlock({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div className="relative">
        <pre className="overflow-x-auto rounded-xl border bg-muted/40 p-3 pr-12 text-xs">
          <code>{text}</code>
        </pre>
        <button
          type="button"
          aria-label={`Copy ${label} config`}
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
          className="absolute top-2 right-2 rounded-lg border bg-background p-1.5 hover:border-primary"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </div>
  );
}

/** Copy-paste setup for the public "Ask Nitish" MCP server. */
export function ConnectMcpCard({
  siteUrl,
  firstName,
}: {
  siteUrl: string;
  firstName: string;
}) {
  const url = `${siteUrl.replace(/\/+$/, "")}/mcp`;
  return (
    <section className="space-y-5 rounded-3xl border bg-card/50 p-6 md:p-10">
      <div className="space-y-2">
        <p className="inline-flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-primary">
          <Plug className="h-4 w-4" /> Model Context Protocol
        </p>
        <h2 className="text-2xl font-bold">
          Ask your own AI assistant about me
        </h2>
        <p className="text-muted-foreground">
          Connect this portfolio to Claude, Cursor or VS Code as an MCP server.
          Your assistant can then read my experience and case studies, search my
          work, and check a job description against it. No sign-up, read-only.
        </p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <CopyBlock
          label="Claude (Settings → Connectors → Add custom connector)"
          text={url}
        />
        <CopyBlock
          label="Claude Code"
          text={`claude mcp add --transport http ask-${firstName.toLowerCase()} ${url}`}
        />
        <CopyBlock
          label="Cursor (~/.cursor/mcp.json)"
          text={JSON.stringify(
            { mcpServers: { [`ask-${firstName.toLowerCase()}`]: { url } } },
            null,
            2,
          )}
        />
        <CopyBlock
          label="VS Code (.vscode/mcp.json)"
          text={JSON.stringify(
            {
              servers: {
                [`ask-${firstName.toLowerCase()}`]: { type: "http", url },
              },
            },
            null,
            2,
          )}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        Then ask: <em>“Is {firstName} a fit for this job description?”</em> or{" "}
        <em>“What has {firstName} built with on-prem LLMs?”</em>
      </p>
    </section>
  );
}
