"use client";

import * as TablerIcons from "@tabler/icons-react";
import { IconQuestionMark } from "@tabler/icons-react";

interface DynamicIconProps {
  iconName: string;
  className?: string;
}

export function DynamicIcon({
  iconName,
  className = "h-fill w-full text-neutral-500 dark:text-neutral-300",
}: DynamicIconProps) {
  // Dynamically look uo the icon component by name from the TablerIcons library
  // This allows us to load any icon based on CMS data without importing each one individually
  // The type cast is necessary because TypeScript can't infer the dynamic lookup at compile time
  const Icon = (
    TablerIcons as unknown as Record<
      string,
      React.ComponentType<{ className?: string }>
    >
  )[iconName];

  // If the icon exists, render it; otherwise render a question mark icon
  if (!Icon) {
    return <IconQuestionMark className={className} />;
  }
  return <Icon className={className} />;
}
