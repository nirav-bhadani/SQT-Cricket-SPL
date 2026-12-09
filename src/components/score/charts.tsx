"use client";
// Monochrome charts. Identity never relies on colour: bars vs hatched bars (powerplay),
// ringed markers (wickets), solid vs dotted lines with end labels (innings).
import { useId, useState } from "react";
import type { Innings, Match } from "@/lib/engine";
import { plural } from "./bits";

const W = 600;
const H = 220;
const PAD = { l: 30, r: 14, t: 18, b: 26 };

function niceMax(v: number) {
  const steps = [6, 8, 10, 12, 16, 20, 24, 30, 36, 40, 50, 60];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 10) * 10;
}

/** Completed + current overs of an innings: runs and wickets per over. */
function overSeries(inn: Innings) {
  const n = Math.ceil(inn.balls / 6) || (inn.overRuns[0] ? 1 : 0);
  const rows: { over: number; runs: number; wkts: number }[] = [];
  for (let i = 0; i < Math.max(n, inn.overs.findLastIndex((o) => o.length) + 1); i++) {
    rows.push({ over: i + 1, runs: inn.overRuns[i] ?? 0, wkts: inn.overWkts[i] ?? 0 });
  }
  return rows;
}

/** Manhattan: runs in each over as bars; wickets as ringed markers on top. */
export function Manhattan({ inn, match }: { inn: Innings; match: Match }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const rows = overSeries(inn);
  const totalOvers = inn.maxBalls / 6;
  const max = niceMax(Math.max(6, ...rows.map((r) => r.runs)));
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const slot = iw / totalOvers;
  const bw = Math.max(4, Math.min(26, slot - 4));
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = [0, max / 2, max];
  const ppOvers = inn.ppBalls / 6;
  const h = hover != null ? rows[hover] : null;

  if (!rows.length) return <p className="muted">The chart starts after the first ball.</p>;

  return (
    <figure className="chart" style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={`${id}-t`}
        onPointerLeave={() => setHover(null)}
      >
        <title id={`${id}-t`}>
          {`Runs per over, ${match.teams[inn.bat].name}: ${rows.map((r) => `over ${r.over} ${r.runs}${r.wkts ? ` (${plural(r.wkts, "wicket")})` : ""}`).join(", ")}`}
        </title>
        <defs>
          <pattern
            id="hatch"
            width="5"
            height="5"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="5" height="5" fill="var(--bg)" />
            <line x1="0" y1="0" x2="0" y2="5" stroke="var(--fg)" strokeWidth="2.2" />
          </pattern>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} />
            <text className="axis" x={PAD.l - 8} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {rows.map((r, i) => {
          const x = PAD.l + i * slot + (slot - bw) / 2;
          const top = y(r.runs);
          const hgt = Math.max(0, PAD.t + ih - top);
          return (
            <g key={r.over}>
              {hgt > 0 && (
                <path
                  className={r.over <= ppOvers ? "bar bar-pp" : "bar"}
                  stroke={r.over <= ppOvers ? "var(--fg)" : "none"}
                  strokeWidth={r.over <= ppOvers ? 1.5 : 0}
                  d={`M${x},${PAD.t + ih} V${top + Math.min(4, hgt)} q0,-4 4,-4 h${bw - 8} q4,0 4,4 V${PAD.t + ih} Z`}
                />
              )}
              {Array.from({ length: r.wkts }, (_, k) => (
                <circle key={k} className="wk" cx={x + bw / 2} cy={top - 9 - k * 14} r={5} />
              ))}
              <rect
                className="hit"
                x={PAD.l + i * slot}
                y={PAD.t}
                width={slot}
                height={ih}
                onPointerEnter={() => setHover(i)}
                onPointerDown={() => setHover(i)}
              />
            </g>
          );
        })}
        {Array.from({ length: totalOvers }, (_, i) => i + 1)
          .filter((o) => o === 1 || o % (totalOvers > 12 ? 4 : 2) === 0 || o === totalOvers)
          .map((o) => (
            <text
              key={o}
              className="axis"
              x={PAD.l + (o - 0.5) * slot}
              y={H - 6}
              textAnchor="middle"
            >
              {o}
            </text>
          ))}
      </svg>
      {h && (
        <div
          className="tip"
          style={{
            left: `${((PAD.l + (h.over - 0.5) * slot) / W) * 100}%`,
            top: `${(y(h.runs) / H) * 100}%`,
          }}
        >
          <b>Over {h.over}</b>
          {plural(h.runs, "run")}
          {h.wkts ? `, ${plural(h.wkts, "wicket")}` : ""}
        </div>
      )}
      <figcaption className="chart-key">
        <span>
          <i className="key-bar" /> Runs in the over
        </span>
        {ppOvers > 0 && (
          <span>
            <i className="key-pp" /> Powerplay
          </span>
        )}
        <span>
          <i className="key-wk" /> Wicket
        </span>
      </figcaption>
    </figure>
  );
}

/** Worm: cumulative runs after each over for both innings of a pair. One axis, end labels, no colour. */
export function Worm({ a, b, match }: { a: Innings; b: Innings; match: Match }) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const cum = (inn: Innings) => {
    const pts = [0];
    const n = overSeries(inn).length;
    let s = 0;
    for (let i = 0; i < n; i++) {
      s += inn.overRuns[i] ?? 0;
      pts.push(s);
    }
    return pts;
  };
  const pa = cum(a);
  const pb = cum(b);
  const totalOvers = Math.max(a.maxBalls, b.maxBalls) / 6;
  const max = niceMax(Math.max(a.runs, b.runs, b.target ?? 0, 12) * 1.08);
  const iw = W - PAD.l - PAD.r - 28;
  const ih = H - PAD.t - PAD.b;
  const x = (o: number) => PAD.l + (o / totalOvers) * iw;
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const path = (pts: number[]) =>
    pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const ticks = [0, Math.round(max / 2), max];
  const ta = match.teams[a.bat].short;
  const tb = match.teams[b.bat].short;
  const hv = hover;

  return (
    <figure className="chart" style={{ margin: 0 }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-labelledby={`${id}-t`}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const o = Math.round(((px - PAD.l) / iw) * totalOvers);
          const last = Math.max(pa.length, pb.length) - 1;
          setHover(o >= 1 && o <= last ? o : null);
        }}
      >
        <title id={`${id}-t`}>
          {`Run race. ${match.teams[a.bat].name} ${a.runs}, ${match.teams[b.bat].name} ${b.runs} after ${pb.length - 1} overs.`}
        </title>
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.l} x2={PAD.l + iw} y1={y(t)} y2={y(t)} />
            <text className="axis" x={PAD.l - 8} y={y(t) + 4} textAnchor="end">
              {t}
            </text>
          </g>
        ))}
        {[0, Math.round(totalOvers / 2), totalOvers].map((o) => (
          <text key={o} className="axis" x={x(o)} y={H - 6} textAnchor="middle">
            {o}
          </text>
        ))}
        {hv != null && <line className="cross" x1={x(hv)} x2={x(hv)} y1={PAD.t} y2={PAD.t + ih} />}
        <path className="ln" d={path(pa)} />
        <path className="ln ln-2" d={path(pb)} />
        <text className="end-lbl" x={x(pa.length - 1) + 8} y={y(pa[pa.length - 1]) + 4}>
          {ta}
        </text>
        <text
          className="end-lbl"
          x={x(pb.length - 1) + 8}
          y={
            y(pb[pb.length - 1]) +
            (Math.abs(y(pb[pb.length - 1]) - y(pa[pa.length - 1])) < 16 && pa.length === pb.length
              ? 18
              : 4)
          }
        >
          {tb}
        </text>
        {hv != null && pa[hv] != null && (
          <circle
            cx={x(hv)}
            cy={y(pa[hv])}
            r={5}
            fill="var(--fg)"
            stroke="var(--bg)"
            strokeWidth={2}
          />
        )}
        {hv != null && pb[hv] != null && (
          <circle
            cx={x(hv)}
            cy={y(pb[hv])}
            r={5}
            fill="var(--bg)"
            stroke="var(--fg)"
            strokeWidth={2.5}
          />
        )}
      </svg>
      {hv != null && (
        <div
          className="tip"
          style={{ left: `${(x(hv) / W) * 100}%`, top: `${(PAD.t / H) * 100}%` }}
        >
          <b>After {plural(hv, "over")}</b>
          {ta} {pa[hv] ?? "–"} · {tb} {pb[hv] ?? "–"}
        </div>
      )}
      <figcaption className="chart-key">
        <span>
          <i className="key-ln" /> {match.teams[a.bat].name}
        </span>
        <span>
          <i className="key-ln2" /> {match.teams[b.bat].name}
        </span>
      </figcaption>
    </figure>
  );
}
