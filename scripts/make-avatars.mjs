// Generates the player avatars in public/avatars/ (run: node scripts/make-avatars.mjs).
// Art: "Croodles" by vijay verma, CC BY 4.0 (https://www.figma.com/community/file/966199982810283152),
// via DiceBear. Drawn in black ink to match the black and white kits.
//
// Every squad player gets a different hat or hair, so no two characters repeat.
// a1–a13 / b1–b13 are the squad ids from src/lib/seed.ts. x1–x14 are spares for players the
// scorer adds on the day (see avatarSrc in src/components/score/bits.tsx).
import fs from "node:fs";
import path from "node:path";
import { createAvatar } from "@dicebear/core";
import { croodles } from "@dicebear/collection";

const out = path.resolve("public/avatars");
fs.mkdirSync(out, { recursive: true });

const tops = croodles.schema.properties.top.items.enum; // 29 hats and hairstyles
const eyes = croodles.schema.properties.eyes.items.enum; // 16
const mouths = croodles.schema.properties.mouth.items.enum; // 18
const noses = croodles.schema.properties.nose.items.enum; // 9

// Girls in the squads get long hair, a ponytail or pigtails, and never a beard or mustache.
const GIRLS = { a12: "variant15", a13: "variant16", b13: "variant14" }; // Hasti, Rinkal, Shivani
const GIRL_TOPS = [
  "variant11",
  "variant12",
  "variant13",
  "variant14",
  "variant15",
  "variant16",
  "variant17",
];
// The boys' hats and hair: every short style, plus one long-haired rocker (always bearded)
const ROCKER = "variant13";
const boyTops = tops.filter((x) => !GIRL_TOPS.includes(x));
boyTops.splice(7, 0, ROCKER);
// A fixed shuffle so the result never changes between runs
const shuffle = (list) =>
  list
    .map((x, i) => [x, (i * 11) % list.length])
    .sort((a, b) => a[1] - b[1])
    .map((x) => x[0]);
const boyOrder = shuffle(boyTops);
// Spares for players added on the day (could be anyone): the unused girls' styles, then the rest
const spareTops = ["variant17", "variant12", "variant11", ...shuffle(tops)];

const ids = [
  ...Array.from({ length: 13 }, (_, i) => `a${i + 1}`),
  ...Array.from({ length: 13 }, (_, i) => `b${i + 1}`),
  ...Array.from({ length: 14 }, (_, i) => `x${i + 1}`),
];

const seen = new Set();
const usedTops = new Set();
let boy = 0;
let spare = 0;
ids.forEach((id, i) => {
  const girl = GIRLS[id];
  let top;
  if (girl) top = girl;
  else if (id.startsWith("x")) top = spareTops[spare++];
  else top = boyOrder[boy++];
  if (!id.startsWith("x")) {
    if (usedTops.has(top)) throw new Error(`hair/hat repeated for ${id}`);
    usedTops.add(top);
  }
  const noFace = girl || id.startsWith("x");
  const svg = createAvatar(croodles, {
    seed: `spl-${id}`,
    top: [top],
    eyes: [eyes[(i * 5) % eyes.length]],
    mouth: [mouths[(i * 7) % mouths.length]],
    nose: [noses[(i * 4) % noses.length]],
    topColor: ["0a0a0a"],
    baseColor: ["ffffff"],
    beardProbability: top === ROCKER && !girl ? 100 : noFace ? 0 : i % 6 === 3 ? 100 : 0,
    mustacheProbability: noFace ? 0 : i % 6 === 1 ? 100 : 0,
  }).toString();
  if (seen.has(svg)) throw new Error(`duplicate avatar for ${id}`);
  seen.add(svg);
  fs.writeFileSync(path.join(out, `${id}.svg`), svg);
});
console.log(`${ids.length} avatars written to public/avatars (all different)`);
