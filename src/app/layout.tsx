import type { Metadata, Viewport } from "next";
import { JsonLd } from "@/components/seo/json-ld";
import { ServiceWorker } from "@/components/pwa/sw-register";
import { site } from "@/config/site";
import { fontVariables } from "@/lib/fonts";
import { matchSchema } from "@/lib/schema";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: site.locale,
    url: "/",
    title: "SPL Live: Dashing Daxers v Mighty Rajus",
    description:
      "Ball-by-ball live score of the Softqube Premier League, Saturday 12 December 2026.",
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
  appleWebApp: { capable: true, title: site.name, statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f3f0",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={site.lang} className={fontVariables} data-kit="light">
      <body>
        {children}
        <ServiceWorker />
        <JsonLd data={matchSchema()} />
      </body>
    </html>
  );
}
