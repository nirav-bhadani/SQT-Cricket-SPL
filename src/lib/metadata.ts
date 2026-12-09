import type { Metadata } from "next";
import { site } from "@/config/site";

type PageMeta = {
  /** 50–60 characters; the layout template appends " | Site Name". */
  title: string;
  /** 140–160 characters. */
  description: string;
  /** Path of this page, e.g. "/services/web-design". Used for canonical + og:url. */
  path: string;
  /** Social image (1200×630). Defaults to the root opengraph image. */
  image?: string;
  noindex?: boolean;
};

/**
 * Per-page metadata with canonical, Open Graph and Twitter set consistently.
 * Usage in a page:  export const metadata = pageMetadata({ title, description, path: "/about" });
 */
export function pageMetadata({ title, description, path, image, noindex }: PageMeta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: site.name,
      locale: site.locale,
      url: path,
      title,
      description,
      ...(image ? { images: [{ url: image, width: 1200, height: 630 }] } : {}),
    },
    twitter: { card: "summary_large_image", title, description },
    ...(noindex ? { robots: { index: false, follow: false } } : {}),
  };
}
