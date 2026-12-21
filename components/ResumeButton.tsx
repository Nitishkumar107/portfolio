import { FileDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Site-wide résumé download, shown next to the theme toggle on every page.
 * The PDF is generated from the latest Sanity content on each request (see app/resume.pdf).
 * Plain <a>: a PDF route isn't a page, so skip client-side routing.
 * download=1, not a bare ?download: Vercel drops empty query values.
 */
export function ResumeButton() {
  return (
    <a
      href="/resume.pdf?download=1"
      download
      title="Download my résumé (PDF, always up to date)"
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-full px-3 sm:px-4 text-sm font-medium",
        "bg-white/50 dark:bg-black/50 backdrop-blur-md",
        "shadow-[0_8px_32px_0_rgba(31,38,135,0.15)] dark:shadow-[0_8px_32px_0_rgba(0,0,0,0.3)]",
        "hover:bg-white/80 dark:hover:bg-black/70 hover:scale-105 transition-all duration-300 ease-in-out",
        "text-neutral-700 dark:text-neutral-200",
      )}
    >
      <FileDown className="h-[1.1rem] w-[1.1rem]" aria-hidden />
      {/* Icon only on small screens; the title and sr-only text keep it labelled */}
      <span className="hidden sm:inline">Résumé</span>
      <span className="sr-only sm:hidden">Download résumé</span>
    </a>
  );
}
