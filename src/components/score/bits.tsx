// Small presentational pieces shared by the live page and the scorer page.
import Image from "next/image";
import type { BallMark, Match, TeamKey } from "@/lib/engine";
import { SQUAD_ID } from "@/lib/players";

export type Kit = "dark" | "light";

/** Which kit a team wears: Dashing Daxers black, Mighty Rajus white (from the squad's dress). */
export function kitOf(match: Match, t: TeamKey): Kit {
  const dress = (match.teams[t].dress || "").toLowerCase();
  if (dress.includes("black") || dress.includes("dark")) return "dark";
  if (dress.includes("white") || dress.includes("light")) return "light";
  return t === "A" ? "dark" : "light";
}

/** The SPL mark: a ball split down its seam. Inherits the page kit (currentColor + --bg). */
export function Mark({ className, invert = false }: { className?: string; invert?: boolean }) {
  const a = invert ? "var(--bg)" : "currentColor";
  const b = invert ? "currentColor" : "var(--bg)";
  const stitches = [];
  for (let i = 0; i < 12; i++) {
    const y = 49 + i * 37.5;
    stitches.push(
      <line
        key={`l${i}`}
        x1={196}
        y1={y + 13}
        x2={220}
        y2={y - 13}
        stroke={b}
        strokeWidth={12.5}
        strokeLinecap="round"
      />,
      <line
        key={`r${i}`}
        x1={316}
        y1={y + 13}
        x2={292}
        y2={y - 13}
        stroke={a}
        strokeWidth={12.5}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <svg className={className} viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="spl-ball">
          <circle cx="256" cy="256" r="240" />
        </clipPath>
      </defs>
      <g clipPath="url(#spl-ball)">
        <rect x="16" y="16" width="240" height="480" fill={a} />
        <rect x="256" y="16" width="240" height="480" fill={b} />
        {stitches}
      </g>
      <circle cx="256" cy="256" r="231" fill="none" stroke="currentColor" strokeWidth="18" />
    </svg>
  );
}

/** The fixed poster ball: each half the opposite of the background behind it. */
export function PosterBall() {
  const st = [];
  for (let i = 0; i < 12; i++) {
    const y = 49 + i * 37.5;
    st.push(
      <line
        key={`l${i}`}
        x1={196}
        y1={y + 13}
        x2={220}
        y2={y - 13}
        stroke="#0a0a0a"
        strokeWidth={12.5}
        strokeLinecap="round"
      />,
      <line
        key={`r${i}`}
        x1={316}
        y1={y + 13}
        x2={292}
        y2={y - 13}
        stroke="#fff"
        strokeWidth={12.5}
        strokeLinecap="round"
      />,
    );
  }
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id="spl-poster">
          <circle cx="256" cy="256" r="240" />
        </clipPath>
      </defs>
      <g clipPath="url(#spl-poster)">
        <rect x="16" y="16" width="240" height="480" fill="#fff" />
        <rect x="256" y="16" width="240" height="480" fill="#0a0a0a" />
        {st}
      </g>
    </svg>
  );
}

/**
 * Cartoon avatar for a player (public/avatars, made by scripts/make-avatars.mjs). A player added in
 * the app as male or female carries their own pick (`ava`). Squad players a1–a13 / b1–b13 each have
 * their own; older added players without a pick get the spares x1–x14 in the order they were added.
 * Returns null when there's no picture left.
 */
export function avatarSrc(match: Match, id: string): string | null {
  const all = [...(match.teams.A.players || []), ...(match.teams.B.players || [])];
  const ava = all.find((p) => p.id === id)?.ava;
  if (ava && /^[fmx]\d{1,2}$/.test(ava)) return `/avatars/${ava}.svg`;
  if (SQUAD_ID.test(id)) return `/avatars/${id}.svg`;
  const late = all
    .filter((p) => !SQUAD_ID.test(p.id) && !p.ava)
    .map((p) => p.id)
    .sort((x, y) => x.slice(1).localeCompare(y.slice(1)));
  const i = late.indexOf(id);
  return i >= 0 && i < 14 ? `/avatars/x${i + 1}.svg` : null;
}

/** Round avatar. Decorative: the player's name is always written next to it. */
export function Avatar({
  match,
  id,
  name,
  size = 36,
}: {
  match: Match;
  id: string;
  name: string;
  size?: number;
}) {
  const src = avatarSrc(match, id);
  if (!src) {
    const initials = name
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();
    return (
      <span className="ava ava-i" style={{ width: size, height: size }} aria-hidden="true">
        {initials}
      </span>
    );
  }
  return (
    <Image className="ava" src={src} alt="" width={size} height={size} unoptimized loading="lazy" />
  );
}

export function Chip({ match, t }: { match: Match; t: TeamKey }) {
  return (
    <span className={`chip chip-${kitOf(match, t)}`} translate="no">
      {match.teams[t].short}
    </span>
  );
}

const BALL_WORD: Record<string, string> = { dot: "dot ball", four: "four", six: "six" };
export function ballWord(b: BallMark) {
  if (b.k === "w") return `wicket (${b.t})`;
  return BALL_WORD[b.k] ?? b.t;
}

/** One delivery as a glyph. Meaning by shape: dot, outline, double ring (4), solid (6), solid square (W), dashed (extra). */
export function Ball({ b }: { b: BallMark }) {
  return (
    <span className={`bl bl-${b.k}`} aria-hidden="true">
      {b.k === "dot" ? "" : b.k === "w" ? "W" : b.t}
    </span>
  );
}

/** This over: every delivery so far, then dashed empty slots for the legal balls still to come. */
export function OverStrip({ balls, label }: { balls: BallMark[]; label: string }) {
  const legal = balls.filter((b) => !/^(Wd|Nb)/.test(b.t)).length;
  const left = Math.max(0, 6 - legal);
  return (
    <ol
      className="over-strip"
      aria-label={`${label}: ${balls.length ? balls.map(ballWord).join(", ") : "no balls yet"}`}
    >
      {balls.map((b, i) => (
        <li key={i}>
          <Ball b={b} />
        </li>
      ))}
      {Array.from({ length: left }, (_, i) => (
        <li key={`e${i}`} aria-hidden="true">
          <span className="bl bl-empty" />
        </li>
      ))}
    </ol>
  );
}

export function BallLegend() {
  return (
    <p className="legend" aria-hidden="true">
      <span>
        <span className="bl bl-dot" /> Dot
      </span>
      <span>
        <span className="bl bl-run">2</span> Runs
      </span>
      <span>
        <span className="bl bl-four">4</span> Four
      </span>
      <span>
        <span className="bl bl-six">6</span> Six
      </span>
      <span>
        <span className="bl bl-w">W</span> Wicket
      </span>
      <span>
        <span className="bl bl-x">Wd</span> Extra
      </span>
    </p>
  );
}

/** A number whose digits roll like a stadium board when they change (transform only). */
export function Odometer({ value, min = 1 }: { value: number; min?: number }) {
  const s = String(value).padStart(min, " ");
  return (
    <span className="odo" aria-hidden="true">
      {[...s].map((c, i) => {
        const d = c === " " ? -1 : Number(c);
        return (
          <span className="odo-d" key={s.length - i} style={d < 0 ? { width: 0 } : undefined}>
            <span
              className="odo-strip"
              style={{ transform: `translateY(${-Math.max(0, d) * 1}em)` }}
            >
              {"0123456789".split("").map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function ago(ts: number, now: number) {
  if (!ts) return "";
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(new Date(ts));
}
