"use client";
import { useEffect, useRef, useState } from "react";
import type { Kit } from "@/components/score/bits";

const THEME = { dark: "#0a0a0a", light: "#f3f3f0" } as const;

/**
 * Puts the page in a team's kit (html[data-kit]) and keeps the browser/status-bar colour in step.
 * When the kit changes after the first paint (new innings, result), a curtain in the new kit sweeps
 * up the screen and the swap happens while it covers the page. Transform only; skipped for reduced motion.
 */
export function useKit(kit: Kit, ready = true) {
  const [sweep, setSweep] = useState<{ kit: Kit; n: number } | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (!ready) return; // the first real kit (after the score loads) applies instantly, no sweep
    const apply = () => {
      document.documentElement.dataset.kit = kit;
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME[kit]);
    };
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (first.current || reduce || document.documentElement.dataset.kit === kit) {
      first.current = false;
      apply();
      return;
    }
    setSweep((s) => ({ kit, n: (s?.n ?? 0) + 1 }));
    const swap = setTimeout(apply, 520);
    const done = setTimeout(() => setSweep(null), 1150);
    return () => {
      clearTimeout(swap);
      clearTimeout(done);
    };
  }, [kit, ready]);

  return sweep ? (
    <div
      key={sweep.n}
      className="curtain go"
      aria-hidden="true"
      style={{ background: THEME[sweep.kit] }}
    />
  ) : null;
}
