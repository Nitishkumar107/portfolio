import { defineQuery } from "next-sanity";
import { sanityFetch } from "@/sanity/lib/live";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";

const SITE_SETTINGS_QUERY = defineQuery(`*[_type == "siteSettings"][0] {
    siteTitle,
    siteDescription,
    logo,
    contactInfo,
    footerSettings
}`);

interface SiteSettings {
  siteTitle: string | null;
  siteDescription: string | null;
  logo: any;
  contactInfo: {
    email?: string | null;
    phone?: string | null;
    address?: string | null;
  } | null;
  footerSettings: {
    copyrightText?: string | null;
  } | null;
}

export async function SiteSettingsSection() {
  let settings: SiteSettings | null = null;
  try {
    const { data } = await sanityFetch({ query: SITE_SETTINGS_QUERY });
    settings = data;
  } catch (error) {
    console.error("Error fetching site settings:", error);
    return null;
  }

  if (!settings) {
    return null;
  }

  return (
    <section id="site-settings" className="py-20 bg-muted/50">
      <div className="container mx-auto px-6 text-center">
        <h2 className="text-3xl font-bold mb-8">Site Information</h2>

        <div className="max-w-2xl mx-auto bg-background rounded-xl p-8 shadow-sm">
          {settings.logo && (
            <div className="mb-6 flex justify-center">
              <Image
                src={urlFor(settings.logo).width(100).url()}
                alt="Site Logo"
                width={100}
                height={100}
                className="object-contain"
              />
            </div>
          )}

          <h3 className="text-2xl font-bold mb-4">{settings.siteTitle}</h3>
          <p className="text-muted-foreground mb-8">
            {settings.siteDescription}
          </p>

          {settings.contactInfo && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm border-t pt-6">
              {settings.contactInfo.email && (
                <div>
                  <span className="font-semibold block mb-1">Email</span>
                  <a
                    href={`mailto:${settings.contactInfo.email}`}
                    className="text-primary hover:underline"
                  >
                    {settings.contactInfo.email}
                  </a>
                </div>
              )}
              {settings.contactInfo.phone && (
                <div>
                  <span className="font-semibold block mb-1">Phone</span>
                  <a
                    href={`tel:${settings.contactInfo.phone}`}
                    className="text-primary hover:underline"
                  >
                    {settings.contactInfo.phone}
                  </a>
                </div>
              )}
              {settings.contactInfo.address && (
                <div>
                  <span className="font-semibold block mb-1">Address</span>
                  <span className="text-muted-foreground">
                    {settings.contactInfo.address}
                  </span>
                </div>
              )}
            </div>
          )}

          {settings.footerSettings?.copyrightText && (
            <div className="mt-8 pt-6 border-t text-xs text-muted-foreground">
              {settings.footerSettings.copyrightText}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
