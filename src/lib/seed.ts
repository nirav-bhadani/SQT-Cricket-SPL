// Starting data for the match, from the WhatsApp announcement.
// The scorer can change squads and overs in the app; this is only used when the match is created.
import type { Match, Player } from "./engine";

const daxers: [string, Player["tag"]?][] = [
  ["Dax Patel", "C"],
  ["Satish Thummar", "VC"],
  ["Faisal"],
  ["Nirav Bhadani"],
  ["Nikunj Devani"],
  ["Jigesh Gohil"],
  ["Ashish Kakadiya"],
  ["Nitin Suvagia"],
  ["Jeel Suvagia"],
  ["Nikunj Gajera"],
  ["Izhar Khan"],
  ["Hasti Gondaliya"],
  ["Rinkal Khatri"],
];

const rajus: [string, Player["tag"]?][] = [
  ["Raj Patel", "C"],
  ["Jigar Makwana", "VC"],
  ["Meet Ghadiya"],
  ["Avadh"],
  ["Palash"],
  ["Keneth"],
  ["Rutvik Mohite"],
  ["Dhruv Patel"],
  ["Nisit Patel"],
  ["Mohan Prajapati"],
  ["Kavan Gami"],
  ["Ravi"],
  ["Shivani"],
];

/** Hasti, Rinkal and Shivani; everyone else in the squads is male */
const GIRLS = new Set(["a12", "a13", "b13"]);
/** Same as SQUAD_ID in players.ts (kept here so this file has no runtime imports) */
const SQUAD_ID = /^[ab](?:[1-9]|1[0-3])$/;

const squad = (list: [string, Player["tag"]?][], prefix: string): Player[] =>
  list.map(([name, tag], i) => {
    const id = `${prefix}${i + 1}`;
    return { id, name, tag: tag || "", g: GIRLS.has(id) ? "f" : "m" };
  });

/** First ball (IST). The live page always uses these, so a stored match with an older time is overridden. */
export const STARTS_AT = "2026-12-12T09:00:00+05:30";
export const START_TIME = "9:00 AM";
/** Time on the live page's "When" line only. First ball, countdown and rules stay at START_TIME. */
export const WHEN_TIME = "8:00 AM";

/** Default overs per innings. Reset scores also puts the overs back to this. */
export const DEFAULT_OVERS = 16;

/**
 * Bump this when the default settings change. A stored match older than this gets the new
 * defaults (overs, start time) when it is read; the scorer's next save stores them for good.
 * After that, an overs change the scorer makes on purpose is kept.
 */
export const SETTINGS_VERSION = 2;

export function upgradeMatch(m: Match): Match {
  const out =
    (m.settingsVersion ?? 0) >= SETTINGS_VERSION
      ? m
      : {
          ...m,
          overs: DEFAULT_OVERS,
          time: START_TIME,
          startsAt: STARTS_AT,
          settingsVersion: SETTINGS_VERSION,
        };
  return withGenders(out);
}

/** Matches saved before genders existed: squad players get theirs (male, or female for the girls). */
function withGenders(m: Match): Match {
  const missing = (p: Player) => !p.g && SQUAD_ID.test(p.id);
  if (!m.teams?.A?.players?.some(missing) && !m.teams?.B?.players?.some(missing)) return m;
  const fill = (players: Player[]): Player[] =>
    players.map((p) => (missing(p) ? { ...p, g: GIRLS.has(p.id) ? "f" : "m" } : p));
  return {
    ...m,
    teams: {
      A: { ...m.teams.A, players: fill(m.teams.A.players) },
      B: { ...m.teams.B, players: fill(m.teams.B.players) },
    },
  };
}

export function seedMatch(): Match {
  return {
    title: "Softqube Premier League",
    date: "Saturday, 12 December 2026",
    time: START_TIME,
    startsAt: STARTS_AT,
    venue: "Khodaldham Ground, Nikol",
    map: "https://maps.app.goo.gl/xmv4impckSxm963v5",
    umpire: "Divyesh Suvagia",
    overs: DEFAULT_OVERS,
    ppOvers: 4,
    maxBowlerOvers: 4,
    teams: {
      A: { name: "Dashing Daxers", short: "DD", dress: "Black", players: squad(daxers, "a") },
      B: { name: "Mighty Rajus", short: "MR", dress: "White", players: squad(rajus, "b") },
    },
    // The overs rule is added by the page from the overs setting, so it stays right if overs change.
    rules: [
      "Powerplay: first 4 overs. Only 2 fielders outside the 30-yard circle.",
      "Each bowler can bowl a maximum of 4 overs.",
      "No-balls and wides count as 1 extra run. A no-ball gives a free hit on the next delivery.",
      "On a free hit, the batter can only be out run out.",
      "Bowled: if the ball hits the stumps directly and the impact point is below the batter’s chest, the batter is out.",
      "Overthrows count as normal runs.",
      "The umpire’s decision is final.",
    ],
    events: [],
    rev: 0,
    updatedAt: 0,
    settingsVersion: SETTINGS_VERSION,
  };
}
