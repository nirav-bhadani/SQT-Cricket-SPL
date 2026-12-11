// Player details shared by the live page and the scorer: roles and cartoon pictures.
import type { Gender, Match, Role } from "./engine";

export const ROLE_LABEL: Record<Exclude<Role, "">, string> = {
  bat: "Batter",
  bowl: "Bowler",
  ar: "All-rounder",
  wk: "Wicket-keeper",
};

export const roleLabel = (role: Role | undefined) => (role ? ROLE_LABEL[role] : "");

/** The squad players a1–a13 / b1–b13 each have their own cartoon. */
export const SQUAD_ID = /^[ab](?:[1-9]|1[0-3])$/;

/** Spare cartoons for players added in the app (made by scripts/make-avatars.mjs). */
const SPARES: Record<Gender, string[]> = {
  f: Array.from({ length: 8 }, (_, i) => `f${i + 1}`),
  m: Array.from({ length: 16 }, (_, i) => `m${i + 1}`),
};

/** The first spare cartoon for this gender that nobody else in the match has. "" when all are taken. */
export function pickAvatar(match: Match, g: Gender, forId?: string): string {
  const used = new Set(
    [...match.teams.A.players, ...match.teams.B.players]
      .filter((p) => p.id !== forId && p.ava)
      .map((p) => p.ava),
  );
  return SPARES[g].find((a) => !used.has(a)) ?? "";
}
