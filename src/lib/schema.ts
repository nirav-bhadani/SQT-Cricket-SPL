import { site } from "@/config/site";

/** SportsEvent JSON-LD for the match (helps search show the fixture). */
export function matchSchema() {
  const m = site.match;
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${m.name} · Softqube Premier League`,
    sport: "Cricket",
    startDate: m.startDate,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    url: site.url,
    image: `${site.url}/opengraph-image.png`,
    location: {
      "@type": "Place",
      name: m.venue,
      address: { "@type": "PostalAddress", addressLocality: m.city, addressCountry: "IN" },
    },
    competitor: m.teams.map((name) => ({ "@type": "SportsTeam", name })),
    organizer: { "@type": "Organization", name: "Softqube Technologies" },
  };
}
