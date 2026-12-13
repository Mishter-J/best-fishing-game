// world.js — the pier's facts: fishing spots, fish species, gear, and the day clock.
// Everything the other modules need to agree on lives here, and nothing here draws.

export const VIEW = { w: 1280, h: 720, waterline: 402 };

export const DAY = { startHour: 6, endHour: 19.5, seconds: 300 };

export const SPOTS = [
  {
    id: "shallows",
    name: "Pier Shallows",
    tagline: "Warm boards, easy fish, quick bites.",
    depth: 0.34,
    biteRate: 1.35,
    table: [
      ["moon-minnow", 34], ["ember-koi", 22], ["kelp-perch", 18],
      ["glass-tetra", 14], ["old-boot", 7], ["star-puffer", 5],
    ],
  },
  {
    id: "kelp",
    name: "Kelp Edge",
    tagline: "Green shadows. Patient fish, better coin.",
    depth: 0.58,
    biteRate: 1.0,
    table: [
      ["kelp-perch", 30], ["glass-tetra", 20], ["ember-koi", 16],
      ["lantern-eel", 14], ["crown-salmon", 12], ["old-boot", 4], ["star-puffer", 4],
    ],
  },
  {
    id: "channel",
    name: "Deep Channel",
    tagline: "Cold and dark. The lantern fish live here.",
    depth: 0.84,
    biteRate: 0.72,
    table: [
      ["crown-salmon", 26], ["lantern-eel", 24], ["abyss-lantern", 16],
      ["kelp-perch", 14], ["glass-tetra", 10], ["old-boot", 5], ["star-puffer", 5],
    ],
  },
];

// rarity: 1 common .. 5 legendary. fight: how hard it pulls. value: coins per kilo.
export const SPECIES = {
  "moon-minnow":  { name: "Moon Minnow",    rarity: 1, kg: [0.08, 0.3],  value: 14,  fight: 0.35, body: "#cfd8e6", belly: "#f4f7fb", fin: "#8fa6c4", pattern: "plain" },
  "ember-koi":    { name: "Ember Koi",      rarity: 2, kg: [0.4, 1.6],   value: 30,  fight: 0.55, body: "#f2762e", belly: "#ffd9a8", fin: "#c44b12", pattern: "patches" },
  "kelp-perch":   { name: "Kelp Perch",     rarity: 2, kg: [0.3, 1.2],   value: 26,  fight: 0.6,  body: "#4d9e57", belly: "#d8efc0", fin: "#2c6e3e", pattern: "stripes" },
  "glass-tetra":  { name: "Glass Tetra",    rarity: 3, kg: [0.1, 0.45],  value: 85,  fight: 0.5,  body: "#9fe8ef", belly: "#eaffff", fin: "#37b6c9", pattern: "shine" },
  "lantern-eel":  { name: "Lantern Eel",    rarity: 3, kg: [0.5, 2.0],   value: 64,  fight: 0.85, body: "#3d5a80", belly: "#bcd6f7", fin: "#22384f", pattern: "glow" },
  "crown-salmon": { name: "Crown Salmon",   rarity: 4, kg: [1.2, 4.5],   value: 58,  fight: 1.0,  body: "#e88ca0", belly: "#ffe3e3", fin: "#b84a63", pattern: "spots" },
  "star-puffer":  { name: "Star Puffer",    rarity: 4, kg: [0.3, 0.9],   value: 130, fight: 0.7,  body: "#f2c94c", belly: "#fff3c4", fin: "#d99a16", pattern: "puffer" },
  "abyss-lantern":{ name: "Abyss Lantern",  rarity: 5, kg: [0.8, 3.2],   value: 190, fight: 1.25, body: "#26355e", belly: "#8fb8e8", fin: "#141f38", pattern: "glow" },
  "old-boot":     { name: "Old Boot",       rarity: 1, kg: [0.6, 0.6],   value: 1,   fight: 0.15, body: "#7a5a3a", belly: "#5d422a", fin: "#4a3320", pattern: "boot" },
};

export const GEAR = [
  { id: "rod",    name: "Rod",    levels: ["Bamboo Rod", "Cedar Rod", "Carbon Rod", "Lantern Rod"],
    prices: [0, 60, 170, 420], blurb: "Cast farther, land the bobber truer." },
  { id: "line",   name: "Line",   levels: ["Twine", "Braided Line", "Silk Line", "Moonwire"],
    prices: [0, 50, 150, 380], blurb: "Hold more tension before it snaps." },
  { id: "lure",   name: "Lure",   levels: ["Bread Crumb", "Glow Grub", "Ember Fly", "Star Lure"],
    prices: [0, 55, 160, 400], blurb: "Quicker bites, rarer visitors." },
  { id: "cooler", name: "Cooler", levels: ["Wicker Basket", "Tin Cooler", "Ice Chest", "Harbor Vault"],
    prices: [0, 45, 140, 340], blurb: "Carry more fish before you must sell." },
];

export const COOLER_CAPACITY = [6, 10, 16, 26];

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function pickWeighted(rng, table) {
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rng() * total;
  for (const [id, w] of table) {
    roll -= w;
    if (roll <= 0) return id;
  }
  return table[table.length - 1][0];
}

// Dawn and dusk are the generous hours: rare fish bite more, and the log says so.
export function goldenHour(hour) {
  return hour < 8 || hour > 17.5;
}

export function rollCatch(rng, spot, hour, lureLevel) {
  let table = spot.table.map(([id, w]) => {
    const rarity = SPECIES[id].rarity;
    const golden = goldenHour(hour) && rarity >= 3 ? 1.9 : 1;
    const lure = rarity >= 3 ? 1 + lureLevel * 0.45 : 1;
    return [id, w * golden * lure];
  });
  const id = pickWeighted(rng, table);
  const sp = SPECIES[id];
  const kg = sp.kg[0] + Math.pow(rng(), 1.6) * (sp.kg[1] - sp.kg[0]);
  const coins = Math.max(1, Math.round(kg * sp.value));
  return { id, kg: Math.round(kg * 100) / 100, coins, rarity: sp.rarity };
}

export function formatHour(hour) {
  const h = Math.floor(hour);
  const m = Math.floor((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function dayGrade(earned, catches) {
  if (earned >= 900) return "S — Harbor Legend";
  if (earned >= 550) return "A — Fine Angler";
  if (earned >= 320) return "B — Steady Hand";
  if (earned >= 160) return "C — Warming Up";
  return catches > 0 ? "D — A Quiet Day" : "— The Fish Won";
}
