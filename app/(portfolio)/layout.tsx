import {
  ClerkProvider,
  SignedIn,
  SignedOut,
  SignInButton,
  SignUpButton,
  UserButton,
} from "@clerk/nextjs";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { SanityLive } from "@/sanity/lib/live";
import { DisableDraftMode } from "@/components/DisableDraftMode";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import SidebarToggle from "@/components/SidebarToggle";
import { ThemeProvider } from "@/components/theme-provider";
import { ModeToggle } from "@/components/DarkModeToggle";
import { VisualEditing } from "next-sanity";
import { draftMode } from "next/headers";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GenAI portfolio",
  description: "GenAI portfolio",
};

import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Script from "next/script";
import { FloatingDock } from "@/components/FloatingDock";

const USER_QUERY = defineQuery(`*[_id == "singleton-profile"][0]{
    firstName,
    lastName,
    email
}`);

const CHAT_PROFILE_QUERY = defineQuery(`*[_id == "singleton-profile"][0]{
    _id,
    _type,
    _createdAt,
    _updatedAt,
    _rev,
    firstName,
    lastName,
    email,
    headline,
    shortBio,
    phone,
    location,
    availability,
    socialLinks,
    yearsOfExperience,
    skills,
    profileImage,
}`);

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { data: user } = await sanityFetch({ query: USER_QUERY });
  const { data: chatProfile } = await sanityFetch({
    query: CHAT_PROFILE_QUERY,
  });
  console.log(
    "RootLayout: OPENAI_API_KEY present?",
    !!process.env.OPENAI_API_KEY,
  );

  return (
    <ClerkProvider>
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} antialiased`}
          suppressHydrationWarning
        >
          <ThemeProvider
            attribute="class"
            defaultTheme="system"
            enableSystem
            disableTransitionOnChange
          >
            <SidebarProvider>
              <Script
                src="https://cdn.platform.openai.com/deployments/chatkit/chatkit.js"
                strategy="afterInteractive"
              />
              <SidebarInset>{children} </SidebarInset>
              <AppSidebar side="right" user={user} chatProfile={chatProfile} />

              <FloatingDock />
              <SidebarToggle />
              <div className="fixed top-4 right-4 z-50 flex items-center gap-2">
                <ModeToggle />
                <SignedIn>
                  <UserButton afterSignOutUrl="/" />
                </SignedIn>
              </div>
            </SidebarProvider>
            <SanityLive />
            {(await draftMode()).isEnabled && (
              <>
                <VisualEditing />
                <DisableDraftMode />
              </>
            )}
          </ThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
