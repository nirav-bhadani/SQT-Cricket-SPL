/** Site-wide facts in one place: metadata, manifest, sitemap and robots read from here. */
const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const site = {
  name: "SPL Live",
  title: "SPL Live · Dashing Daxers v Mighty Rajus",
  description:
    "Ball-by-ball live score of the Softqube Premier League: Dashing Daxers v Mighty Rajus, Saturday 12 December 2026, Khodaldham Ground, Nikol.",
  /** Production origin, no trailing slash. Vercel provides the production domain at build time. */
  url:
    process.env.NEXT_PUBLIC_SITE_URL ??
    (vercelProd ? `https://${vercelProd}` : "https://spl-live.vercel.app"),
  lang: "en",
  locale: "en_IN",
  routes: ["/"],
  match: {
    name: "Dashing Daxers v Mighty Rajus",
    startDate: "2026-12-12T08:00:00+05:30",
    venue: "Khodaldham Ground, Nikol",
    city: "Ahmedabad",
    teams: ["Dashing Daxers", "Mighty Rajus"],
  },
};
