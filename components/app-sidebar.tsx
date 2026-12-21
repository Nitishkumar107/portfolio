"use client";

import * as React from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  Home,
  User,
  Briefcase,
  FileText,
  MessageSquare,
  Settings,
  Palette,
  Github,
  Linkedin,
  Twitter,
  Bot,
  LayoutDashboard,
  ChevronRight,
  Award,
  BookOpen,
  Mic,
  Users,
  Code,
  Send,
  Globe,
  PenTool,
  Share2,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import Chat from "./chat/Chat";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";

// Navigation Data Structure
const data = {
  navMain: [
    {
      title: "Portfolio",
      url: "#",
      icon: Briefcase,
      isActive: true,
      items: [
        { title: "Projects", url: "#projects", icon: Code },
        { title: "Skills", url: "#skills", icon: PenTool },
        { title: "Services", url: "#services", icon: Briefcase },
      ],
    },
    {
      title: "Professional Background",
      url: "#",
      icon: User,
      items: [
        { title: "Work Experience", url: "#experience", icon: Briefcase },
        { title: "Education", url: "#education", icon: BookOpen },
        { title: "Certifications", url: "#certifications", icon: Award },
        { title: "Achievements & Rewards", url: "#achievements", icon: Award },
      ],
    },
    {
      title: "Content & Community",
      url: "#",
      icon: Share2,
      items: [
        { title: "Blog Posts", url: "#blog", icon: FileText },
        { title: "Articles", url: "#articles", icon: FileText },
        { title: "Speaking Engagements", url: "#speaking", icon: Mic },
        {
          title: "Community Contributions",
          url: "#contributions",
          icon: Users,
        },
        { title: "Social Media Presence", url: "#social-media", icon: Share2 },
        { title: "Open Source Projects", url: "#open-source", icon: Github },
        { title: "Mentorship Program", url: "#mentorship", icon: Users },
      ],
    },
    {
      title: "Contact",
      url: "#",
      icon: MessageSquare,
      items: [{ title: "New Submission", url: "#contact", icon: Send }],
    },
  ],
  navSecondary: [
    { title: "Navigation Links", url: "#navigation", icon: Globe },
    { title: "Site Settings", url: "#settings", icon: Settings },
  ],
};

export function AppSidebar({
  user,
  chatProfile,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user?: {
    firstName: string | null;
    lastName: string | null;
    email?: string | null;
  } | null;
  chatProfile?: any;
}) {
  const [activeMode, setActiveMode] = React.useState<"nav" | "chat">("nav");
  const displayName = user?.firstName || "Portfolio";

  return (
    <Sidebar collapsible="offcanvas" variant="floating" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              onClick={() =>
                setActiveMode(activeMode === "nav" ? "chat" : "nav")
              }
            >
              <div
                className={`flex aspect-square size-8 items-center justify-center rounded-lg transition-colors ${activeMode === "chat" ? "bg-violet-600 text-white" : "bg-sidebar-primary text-sidebar-primary-foreground"}`}
              >
                {activeMode === "chat" ? (
                  <Bot className="size-5" />
                ) : (
                  <span className="font-bold">P</span>
                )}
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">
                  {activeMode === "chat" ? "AI Twin" : displayName}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {activeMode === "chat" ? "Chat Mode" : "Navigation"}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>

        {/* Mode Switcher */}
        <div className="px-2 py-1">
          <div className="flex p-1 bg-sidebar-accent/50 rounded-lg border border-sidebar-border/50">
            <button
              onClick={() => setActiveMode("nav")}
              className={`flex-1 flex items-center justify-center gap-2 py-1.5 text-xs font-medium rounded-md transition-all ${
                activeMode === "nav"
                  ? "bg-background shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <LayoutDashboard className="size-3.5" />
              <span>Menu</span>
            </button>
            <button
              onClick={() => setActiveMode("chat")}
              className={`flex-1 flex items-center justify-center gap-2 py-1.5 text-xs font-medium rounded-md transition-all ${
                activeMode === "chat"
                  ? "bg-violet-500 text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Bot className="size-3.5" />
              <span>Chat</span>
            </button>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {activeMode === "nav" ? (
          <>
            <SidebarGroup>
              <SidebarGroupLabel>Contents</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {data.navMain.map((item) => (
                    <Collapsible
                      key={item.title}
                      asChild
                      defaultOpen={item.isActive}
                      className="group/collapsible"
                    >
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton tooltip={item.title}>
                            {item.icon && <item.icon />}
                            <span>{item.title}</span>
                            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {item.items?.map((subItem) => (
                              <SidebarMenuSubItem key={subItem.title}>
                                <SidebarMenuSubButton asChild>
                                  <a href={subItem.url}>
                                    {subItem.icon && (
                                      <subItem.icon className="size-4 mr-2" />
                                    )}
                                    <span>{subItem.title}</span>
                                  </a>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            ))}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup className="mt-auto">
              <SidebarGroupContent>
                <SidebarMenu>
                  {data.navSecondary.map((item) => (
                    <SidebarMenuItem key={item.title}>
                      <SidebarMenuButton asChild size="sm">
                        <a href={item.url}>
                          <item.icon />
                          <span>{item.title}</span>
                        </a>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </>
        ) : (
          <div className="flex-1 flex flex-col min-h-0">
            <Suspense
              fallback={
                <div className="p-4 text-sm text-muted-foreground">
                  Loading Chat...
                </div>
              }
            >
              <Chat profile={chatProfile} />
            </Suspense>
          </div>
        )}
      </SidebarContent>

      <SidebarFooter>
        {activeMode === "nav" && (
          <SidebarMenu>
            <SidebarMenuItem>
              <div className="px-2 py-1.5 text-xs text-center text-muted-foreground">
                {displayName}
              </div>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
        <SidebarTrigger />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
