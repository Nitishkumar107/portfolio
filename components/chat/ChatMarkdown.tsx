/**
 * Minimal Markdown for chat answers: paragraphs, bullet/numbered lists, **bold**,
 * `code`, safe links and [n] citations. Builds React elements only (no HTML injection).
 */
import { Fragment, type ReactNode } from "react";

type Citations = Record<string, { url: string; title?: string }>;

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[\d+\]|\[[^\]]+\]\([^)\s]+\))/g;

function safeHref(href: string): string | null {
  if (href.startsWith("/") || href.startsWith("#")) return href;
  try {
    const url = new URL(href);
    return url.protocol === "https:" ||
      url.protocol === "http:" ||
      url.protocol === "mailto:"
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function inline(
  text: string,
  citations: Citations,
  keyPrefix: string,
): ReactNode[] {
  return text.split(INLINE).map((token, i) => {
    const key = `${keyPrefix}-${i}`;
    if (!token) return null;
    if (token.startsWith("**") && token.endsWith("**")) {
      return <strong key={key}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return (
        <code key={key} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">
          {token.slice(1, -1)}
        </code>
      );
    }
    const cite = token.match(/^\[(\d+)\]$/);
    if (cite) {
      const source = citations[cite[1]];
      if (!source) return null; // the model cited a note without a public page: drop the marker
      return (
        <a
          key={key}
          href={source.url}
          title={source.title}
          className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-violet-500/15 px-1 align-super text-[10px] font-semibold text-violet-600 no-underline hover:bg-violet-500/25 dark:text-violet-300"
        >
          {cite[1]}
        </a>
      );
    }
    const link = token.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      const href = safeHref(link[2]);
      return href ? (
        <a
          key={key}
          href={href}
          className="text-violet-600 underline underline-offset-2 dark:text-violet-300"
        >
          {link[1]}
        </a>
      ) : (
        <Fragment key={key}>{link[1]}</Fragment>
      );
    }
    return <Fragment key={key}>{token}</Fragment>;
  });
}

export function ChatMarkdown({
  text,
  citations = {},
}: {
  text: string;
  citations?: Citations;
}) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-2 text-sm leading-relaxed">
      {blocks.map((block, b) => {
        const lines = block.split("\n").filter((l) => l.trim());
        const bullet = /^\s*[-*•]\s+/;
        const numbered = /^\s*\d+[.)]\s+/;
        if (
          lines.length &&
          lines.every((l) => bullet.test(l) || numbered.test(l))
        ) {
          const ordered = numbered.test(lines[0]);
          const Tag = ordered ? "ol" : "ul";
          return (
            <Tag
              // biome-ignore lint/suspicious/noArrayIndexKey: derived from static text, never reordered
              key={b}
              className={`space-y-1 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}
            >
              {lines.map((l, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: derived from static text, never reordered
                <li key={i}>
                  {inline(
                    l.replace(ordered ? numbered : bullet, ""),
                    citations,
                    `${b}-${i}`,
                  )}
                </li>
              ))}
            </Tag>
          );
        }
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: derived from static text, never reordered
          <p key={b}>
            {lines.map((l, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: derived from static text, never reordered
              <Fragment key={i}>
                {i > 0 && <br />}
                {inline(l.replace(/^#+\s*/, ""), citations, `${b}-${i}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
