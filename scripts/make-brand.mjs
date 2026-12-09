// Generates the SPL Live mark, app icons and the social share image.
// Usage: node scripts/make-brand.mjs   (needs Playwright; path via PLAYWRIGHT_DIR or the kavan skills folder)
// The mark: a cricket ball split down its seam, one half black and one half white (the two team kits).
import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

const root = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")),
  "..",
);
const pwDir =
  process.env.PLAYWRIGHT_DIR ||
  path.join(os.homedir(), ".claude/skills/kavan-color-fonts/scripts/node_modules");
const require = createRequire(path.join(pwDir, "noop.js"));
const { chromium } = require("playwright");

const INK = "#0a0a0a";
const PAPER = "#ffffff";

/** Stitches along the seam: herringbone strokes, inverse colour on each half. */
function stitches(
  cx,
  cy,
  r,
  { gap = 0.17, len = 0.13, step = 0.15, w = 0.052, left = PAPER, right = INK } = {},
) {
  const out = [];
  const s = r * step;
  for (let y = cy - r * 0.86; y <= cy + r * 0.86 + 0.1; y += s) {
    const dx = r * gap;
    const l = r * len;
    out.push(
      `<line x1="${cx - dx - l * 0.55}" y1="${y + l * 0.42}" x2="${cx - dx + l * 0.45}" y2="${y - l * 0.42}" stroke="${left}" stroke-width="${r * w}" stroke-linecap="round"/>`,
      `<line x1="${cx + dx + l * 0.55}" y1="${y + l * 0.42}" x2="${cx + dx - l * 0.45}" y2="${y - l * 0.42}" stroke="${right}" stroke-width="${r * w}" stroke-linecap="round"/>`,
    );
  }
  return out.join("");
}

/** The ball on its own (transparent background): left half ink, right half paper, ink ring. */
function ball(
  cx,
  cy,
  r,
  id,
  { ring = INK, leftFill = INK, rightFill = PAPER, sl = PAPER, sr = INK, ringW = 0.075 } = {},
) {
  return `
  <defs><clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
  <g clip-path="url(#${id})">
    <rect x="${cx - r}" y="${cy - r}" width="${r}" height="${r * 2}" fill="${leftFill}"/>
    <rect x="${cx}" y="${cy - r}" width="${r}" height="${r * 2}" fill="${rightFill}"/>
    ${stitches(cx, cy, r, { left: sl, right: sr })}
  </g>
  <circle cx="${cx}" cy="${cy}" r="${r - (r * ringW) / 2}" fill="none" stroke="${ring}" stroke-width="${r * ringW}"/>`;
}

const markSvg = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${ball(256, 256, 240, "m")}</svg>`;

/** App icon: the square is split too, and each half of the ball is the opposite colour of its background. */
function iconSvg(size, { maskable = false } = {}) {
  const r = maskable ? size * 0.3 : size * 0.355;
  const c = size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <rect width="${size / 2}" height="${size}" fill="${PAPER}"/>
  <rect x="${size / 2}" width="${size / 2}" height="${size}" fill="${INK}"/>
  ${ball(c, c, r, "i", { leftFill: INK, rightFill: PAPER, ring: "none", sl: PAPER, sr: INK })}
</svg>`;
}

const ogHtml = (mark) => `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders:wght@800;900&family=Archivo:wght@500;600;700&display=block" rel="stylesheet">
<style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;display:grid;grid-template-columns:1fr 1fr;font-family:Archivo,sans-serif;position:relative;overflow:hidden}
.h{padding:64px 120px 64px 64px;display:flex;flex-direction:column;justify-content:space-between}
.l{background:${INK};color:${PAPER}}
.r{background:${PAPER};color:${INK};padding:64px 64px 64px 120px;text-align:right;align-items:flex-end}
.k{font:600 20px/1 Archivo;letter-spacing:.22em;text-transform:uppercase;opacity:.7}
.t{font:900 118px/.86 'Big Shoulders';text-transform:uppercase;letter-spacing:-.01em}
.m{position:absolute;left:50%;top:50%;width:232px;height:232px;transform:translate(-50%,-50%)}
.m svg{width:100%;height:100%}
.f{font:600 22px/1.3 Archivo}
.live{display:inline-flex;align-items:center;gap:12px;font:800 26px/1 'Big Shoulders';letter-spacing:.24em}
.live i{width:14px;height:14px;border-radius:50%;background:currentColor}
</style></head><body>
<div class="h l"><div class="k">Softqube Premier League</div><div class="t">Dashing<br>Daxers</div><div class="f">Sat 12 Dec 2026 · 9:00 AM</div></div>
<div class="h r"><div class="live"><i></i>LIVE SCORE</div><div class="t">Mighty<br>Rajus</div><div class="f">Khodaldham Ground, Nikol</div></div>
<div class="m">${mark}</div>
</body></html>`;

const pub = path.join(root, "public", "icons");
const app = path.join(root, "src", "app");
await mkdir(pub, { recursive: true });

await writeFile(path.join(pub, "mark.svg"), markSvg());
await writeFile(path.join(app, "icon.svg"), iconSvg(512));
await writeFile(path.join(pub, "icon.svg"), iconSvg(512));

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function png(svg, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg}</body></html>`);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: size, height: size } });
}
for (const s of [192, 512]) await png(iconSvg(s), s, path.join(pub, `icon-${s}.png`));
await png(iconSvg(512, { maskable: true }), 512, path.join(pub, "icon-maskable-512.png"));
await png(iconSvg(180), 180, path.join(app, "apple-icon.png"));

// Social share image (WhatsApp, etc.)
const ballForOg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${ball(256, 256, 240, "o", { leftFill: PAPER, rightFill: INK, ring: "none", sl: INK, sr: PAPER })}</svg>`;
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(ogHtml(ballForOg), { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(app, "opengraph-image.png") });
await browser.close();
console.log("brand assets written");
