"use client";

import { useTheme } from "next-themes";
import { useEffect, useId, useState } from "react";

/** Renders Mermaid source as SVG. mermaid is imported lazily so it only loads on pages that use it. */
export function MermaidDiagram({ chart }: { chart: string }) {
  const id = useId().replace(/:/g, "");
  const { resolvedTheme } = useTheme();
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict", // no HTML/JS from diagram text
          theme: resolvedTheme === "dark" ? "dark" : "default",
        });
        const { svg } = await mermaid.render(`mermaid-${id}`, chart);
        if (!cancelled) {
          setSvg(svg);
          setFailed(false);
        }
      } catch (error) {
        console.error("Mermaid render failed:", error);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chart, id, resolvedTheme]);

  if (failed) {
    // Fall back to the source so the content is never lost
    return (
      <pre className="overflow-x-auto rounded-xl bg-muted p-4 text-xs">
        {chart}
      </pre>
    );
  }

  if (!svg) {
    return <div className="h-64 w-full animate-pulse rounded-xl bg-muted/50" />;
  }

  return (
    <div
      className="flex justify-center overflow-x-auto [&_svg]:h-auto [&_svg]:max-w-full"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG produced by mermaid with securityLevel "strict" (sanitized)
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
