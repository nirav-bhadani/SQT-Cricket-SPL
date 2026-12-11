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
// The boys' hats and hair: every short style, plus short curls (always bearded, so he reads as a boy)
const CURLS = "variant11";
const boyTops = tops.filter((x) => !GIRL_TOPS.includes(x));
boyTops.splice(7, 0, CURLS);
// A fixed shuffle so the result never changes between runs
const shuffle = (list) =>
  list
    .map((x, i) => [x, (i * 11) % list.length])
    .sort((a, b) => a[1] - b[1])
    .map((x) => x[0]);
const boyOrder = shuffle(boyTops);
// Hand-picked looks. Each picked hair swaps with whoever had it, so nobody else changes much.
const PICKS = {
  a4: {
    top: "variant01", // Nirav: neat swept hair, sunglasses, easy smile
    eyes: ["variant09"],
    mouth: ["variant16"],
    nose: ["variant08"],
    beardProbability: 0,
    mustacheProbability: 0,
  },
  a9: { top: "variant09", beard: ["variant02"], beardProbability: 100 }, // Jeel: short spiky hair, goatee
  b11: {
    top: "variant29", // Kavan: styled quiff, sunglasses, round face, easy smile
    face: ["variant07"],
    eyes: ["variant09"],
    mouth: ["variant16"],
    nose: ["variant09"],
    beardProbability: 0,
    mustacheProbability: 0,
  },
  b10: {
    top: "variant20", // Mohan: top hat, sunglasses, long beard, toothy grin
    eyes: ["variant09"],
    mouth: ["variant12"],
    beard: ["variant04"],
    beardProbability: 100,
    mustacheProbability: 0,
  },
  a1: { top: "variant04" }, // Dax keeps a sharp look: swept fringe (after Kavan takes the quiff)
};
const boyIds = Array.from({ length: 13 }, (_, i) => [`a${i + 1}`, `b${i + 1}`])
  .flat()
  .sort((x, y) => x[0].localeCompare(y[0]) || Number(x.slice(1)) - Number(y.slice(1)))
  .filter((id) => !GIRLS[id]);
for (const [id, pick] of Object.entries(PICKS)) {
  const from = boyIds.indexOf(id);
  const to = boyOrder.indexOf(pick.top);
  [boyOrder[from], boyOrder[to]] = [boyOrder[to], boyOrder[from]];
}
// Spares for players added on the day (could be anyone): the unused girls' styles, then the rest
const spareTops = ["variant17", "variant12", "variant11", ...shuffle(tops)];

// Hand-drawn extras on top of a character, in the same black ink
const snakeBody = "M2 270 C -4 222, 84 222, 64 184 S 14 150, 36 116";
const EXTRAS = {
  // Keneth: a friendly striped snake peeking up beside his face
  b6: [
    '<g stroke-linecap="round" stroke-linejoin="round" fill="none">',
    `<path d="${snakeBody}" stroke="#0a0a0a" stroke-width="26"/>`,
    `<path d="${snakeBody}" stroke="#fff" stroke-width="19"/>`,
    `<path d="${snakeBody}" stroke="#0a0a0a" stroke-width="19" stroke-dasharray="4 12" stroke-linecap="butt"/>`,
    '<ellipse cx="40" cy="100" rx="23" ry="17" fill="#fff" stroke="#0a0a0a" stroke-width="3.5"/>',
    '<circle cx="32" cy="95" r="4.5" fill="#fff" stroke="#0a0a0a" stroke-width="2.5"/>',
    '<circle cx="33.5" cy="95.5" r="2" fill="#0a0a0a"/>',
    '<circle cx="49" cy="95" r="4.5" fill="#fff" stroke="#0a0a0a" stroke-width="2.5"/>',
    '<circle cx="50.5" cy="95.5" r="2" fill="#0a0a0a"/>',
    '<path d="M31 106 q9 7 19 0" stroke="#0a0a0a" stroke-width="3"/>',
    '<path d="M61 104 l13 4 m0 0 l6 -5 m-6 5 l6 5" stroke="#0a0a0a" stroke-width="3"/>',
    "</g>",
  ].join(""),
};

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
  const pick = { ...PICKS[id] };
  delete pick.top;
  const svg = createAvatar(croodles, {
    seed: `spl-${id}`,
    top: [top],
    eyes: [eyes[(i * 5) % eyes.length]],
    mouth: [mouths[(i * 7) % mouths.length]],
    nose: [noses[(i * 4) % noses.length]],
    topColor: ["0a0a0a"],
    baseColor: ["ffffff"],
    beardProbability: top === CURLS && !girl ? 100 : noFace ? 0 : i % 6 === 3 ? 100 : 0,
    mustacheProbability: noFace ? 0 : i % 6 === 1 ? 100 : 0,
    ...pick,
  })
    .toString()
    .replace(/<\/svg>$/, `${EXTRAS[id] || ""}</svg>`);
  if (seen.has(svg)) throw new Error(`duplicate avatar for ${id}`);
  seen.add(svg);
  fs.writeFileSync(path.join(out, `${id}.svg`), svg);
});

// Spares by gender: when the scorer adds a player as Male or Female, the app gives them the first
// unused picture from m1–m16 or f1–f8 (see SPARES in src/lib/avatars.ts). x1–x14 stay for players
// added before this existed.
const happyMouths = ["variant02", "variant03", "variant07", "variant10", "variant11", "variant16"];
const girlSpareTops = [...GIRL_TOPS, "variant15"]; // every long style, the ponytail twice
const boySpareTops = shuffle(tops.filter((x) => !GIRL_TOPS.includes(x))).slice(0, 16);
const spareSets = [
  ...girlSpareTops.map((top, k) => [`f${k + 1}`, top, k, true]),
  ...boySpareTops.map((top, k) => [`m${k + 1}`, top, k, false]),
];
for (const [id, top, k, girl] of spareSets) {
  const svg = createAvatar(croodles, {
    seed: `spl-${id}`,
    top: [top],
    eyes: [eyes[(k * 3 + (girl ? 1 : 6)) % eyes.length]],
    mouth: [happyMouths[(k + (girl ? 0 : 3)) % happyMouths.length]],
    nose: [noses[(k * 2 + 1) % noses.length]],
    topColor: ["0a0a0a"],
    baseColor: ["ffffff"],
    beardProbability: !girl && k % 4 === 2 ? 100 : 0,
    mustacheProbability: !girl && k % 4 === 0 ? 100 : 0,
  }).toString();
  if (seen.has(svg)) throw new Error(`duplicate avatar for ${id}`);
  seen.add(svg);
  fs.writeFileSync(path.join(out, `${id}.svg`), svg);
}
console.log(`${ids.length + spareSets.length} avatars written to public/avatars (all different)`);
