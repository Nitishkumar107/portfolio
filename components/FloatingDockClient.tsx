"use client";

import React, { useState, useMemo } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import {
  IconLogout,
  IconMenu2,
  IconX,
  IconDots,
  IconHome,
} from "@tabler/icons-react";
import Link from "next/link";
import { useSidebar } from "@/components/ui/sidebar";
import { DynamicIcon } from "./DynamicIcon";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface NavItem {
  title?: string | null;
  href?: string | null;
  icon?: string | null;
  isExternal?: boolean | null;
}

interface FloatingDockClientProps {
  navItems: NavItem[];
}

interface DockLink {
  title: string;
  href?: string;
  icon: React.ReactNode;
  isExternal?: boolean | null;
  onClick?: () => void;
}

const MAX_VISIBLE_ITEMS_DESKTOP = 6;
const MAX_VISIBLE_ITEMS_MOBILE = 4;

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  IconBrandGithub,
  IconBrandLinkedin,
  IconBrandX,
  IconMail,
  IconPhone,
} from "@tabler/icons-react";

interface ContactData {
  email?: string;
  phone?: string;
  socialLinks?: {
    github?: string;
    linkedin?: string;
    twitter?: string;
  };
}

interface FloatingDockClientProps {
  navItems: NavItem[];
  contactData?: ContactData;
}

export function FloatingDockClient({
  navItems,
  contactData,
}: FloatingDockClientProps) {
  const { isSignedIn } = useUser();
  const { signOut } = useClerk();
  const { open, isMobile, openMobile } = useSidebar();

  // Construct all links
  const allLinks: DockLink[] = useMemo(() => {
    const links: DockLink[] = navItems.map((item) => ({
      title: item.title || "",
      href: item.href || "#",
      icon: (
        <DynamicIcon
          iconName={item.icon || "IconHome"}
          className="h-full w-full"
        />
      ),
      isExternal: item.isExternal,
    }));

    // Add Sign Out button if signed in and sidebar is NOT open
    const isSidebarOpen = isMobile ? openMobile : open;

    if (isSignedIn && !isSidebarOpen) {
      links.push({
        title: "Sign Out",
        icon: <IconLogout className="h-full w-full" />,
        onClick: () => signOut(),
      });
    }

    return links;
  }, [navItems, isSignedIn, isMobile, open, openMobile, signOut]);

  // Check if sidebar is open or user is not signed in
  const isSidebarOpen = isMobile ? openMobile : open;

  if (isSidebarOpen || !isSignedIn) {
    return null;
  }

  return (
    <>
      {/* Desktop Dock */}
      <div className="hidden md:flex fixed bottom-8 left-1/2 -translate-x-1/2 z-[80] items-center justify-center gap-4 rounded-2xl border border-neutral-200 bg-white/30 px-4 py-3 shadow-xl backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/30">
        {allLinks.map((link, idx) => (
          <DockItem key={idx} link={link} />
        ))}

        <ContactDialog contactData={contactData} />
      </div>

      {/* Mobile Dock */}
      <div className="md:hidden fixed bottom-4 right-4 z-80 flex flex-col gap-2 items-end">
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white/30 px-3 py-2 shadow-lg backdrop-blur-md dark:border-neutral-800 dark:bg-neutral-900/30">
          {allLinks.map((link, idx) => (
            <DockItem key={idx} link={link} mobile />
          ))}
          <ContactDialog contactData={contactData} mobile />
        </div>
      </div>
    </>
  );
}

function ContactDialog({
  contactData,
  mobile = false,
}: {
  contactData?: ContactData;
  mobile?: boolean;
}) {
  if (!contactData) return null;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          className={cn(
            "flex items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:border-neutral-800 dark:bg-neutral-800 dark:text-neutral-400 dark:hover:bg-neutral-700 dark:hover:text-neutral-50 transition-colors focus:outline-none",
            mobile ? "h-10 w-10 p-2" : "h-12 w-12 p-2.5",
          )}
        >
          <IconMenu2 className="h-full w-full" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Contact Me</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 py-4">
          {contactData.email && (
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800">
                <IconMail className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
                  Email
                </span>
                <a
                  href={`mailto:${contactData.email}`}
                  className="text-sm font-semibold hover:underline"
                >
                  {contactData.email}
                </a>
              </div>
            </div>
          )}
          {contactData.phone && (
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-100 dark:bg-neutral-800">
                <IconPhone className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-neutral-500 dark:text-neutral-400">
                  Phone
                </span>
                <a
                  href={`tel:${contactData.phone}`}
                  className="text-sm font-semibold hover:underline"
                >
                  {contactData.phone}
                </a>
              </div>
            </div>
          )}
          <div className="flex gap-4 mt-2 justify-center">
            {contactData.socialLinks?.github && (
              <a
                href={contactData.socialLinks.github}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <IconBrandGithub className="h-6 w-6" />
              </a>
            )}
            {contactData.socialLinks?.linkedin && (
              <a
                href={contactData.socialLinks.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <IconBrandLinkedin className="h-6 w-6" />
              </a>
            )}
            {contactData.socialLinks?.twitter && (
              <a
                href={contactData.socialLinks.twitter}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
              >
                <IconBrandX className="h-6 w-6" />
              </a>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DockItem({
  link,
  mobile = false,
}: {
  link: DockLink;
  mobile?: boolean;
}) {
  const content = (
    <div
      className={cn(
        "flex items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-50 transition-colors",
        mobile ? "h-10 w-10 p-2" : "h-12 w-12 p-2.5",
      )}
    >
      {link.icon}
    </div>
  );

  if (link.onClick) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <button onClick={link.onClick} className="focus:outline-none">
              {content}
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{link.title}</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Link
            href={link.href || "#"}
            target={link.isExternal ? "_blank" : undefined}
            className="focus:outline-none"
          >
            {content}
          </Link>
        </TooltipTrigger>
        <TooltipContent>
          <p>{link.title}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
