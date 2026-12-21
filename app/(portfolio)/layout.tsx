import { ClerkProvider, SignedIn, UserButton } from "@clerk/nextjs";
import { SpeedInsights } from "@vercel/speed-insights/next";
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "../globals.css";
import { draftMode } from "next/headers";
import { VisualEditing } from "next-sanity";
import { AppSidebar } from "@/components/app-sidebar";
import { ModeToggle } from "@/components/DarkModeToggle";
import { DisableDraftMode } from "@/components/DisableDraftMode";
import { ResumeButton } from "@/components/ResumeButton";
import SidebarToggle from "@/components/SidebarToggle";
import { ThemeProvider } from "@/components/theme-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { getSeoData, SITE_URL } from "@/lib/site";
import { SanityLive } from "@/sanity/lib/live";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoData();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: seo.title, template: `%s | ${seo.name}` },
    description: seo.description,
    keywords: seo.keywords,
    authors: [{ name: seo.name, url: SITE_URL }],
    alternates: { canonical: "/" },
    openGraph: {
      type: "website",
      url: SITE_URL,
      siteName: seo.name,
      title: seo.title,
      description: seo.description,
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
    },
  };
}

import { defineQuery } from "next-sanity";
import { FloatingDock } from "@/components/FloatingDock";
import { sanityFetch } from "@/sanity/lib/live";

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
    headLine,
    shortBio,
    phone,
    Location,
    availability,
    socialLinks,
    yearOfExperience,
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
            {/* Closed at first: an open sidebar puts a click-catching overlay over the page */}
            <SidebarProvider defaultOpen={false}>
              <SidebarInset>{children} </SidebarInset>
              <AppSidebar side="right" user={user} chatProfile={chatProfile} />

              <FloatingDock />
              <SidebarToggle />
              <div className="fixed top-4 right-4 z-50 flex items-center gap-2">
                <ResumeButton />
                <ModeToggle />
                <SignedIn>
                  <UserButton afterSignOutUrl="/" />
                </SignedIn>
              </div>
            </SidebarProvider>
            <SanityLive />
            <SpeedInsights />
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
