"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";

export function LayoutTextFlip({
  text,
  word,
  duration = 3000,
  className,
}: {
  text: string;
  word: string[];
  duration?: number;
  className?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % word.length);
    }, duration);

    return () => clearInterval(interval);
  }, [word.length, duration]);

  return (
    <div className={className}>
      {text}
      <span className="inline-flex ml-2 relative h-[1.2em] w-auto min-w-[100px] overflow-hidden align-bottom">
        <AnimatePresence mode="wait">
          <motion.span
            key={index}
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="text-primary absolute left-0 whitespace-nowrap"
          >
            {word[index]}
          </motion.span>
        </AnimatePresence>
        {/* Invisible spacer to maintain width */}
        <span className="invisible">{word[index]}</span>
      </span>
    </div>
  );
}
