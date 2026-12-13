// main.js — boots Lantern Tide, owns the day's state, input, and the frame loop.
// Mechanics live in fishing.js, facts in world.js, painting in render.js + hud.js.

import { VIEW, SPOTS, GEAR, COOLER_CAPACITY, DAY, makeRng } from "./world.js";
import { createFishing, updateFishing, startCharge, releaseCast, strike, resetCast, burst, ripple, clamp } from "./fishing.js";
import { drawScene } from "./render.js";
import { drawHud } from "./hud.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
document.getElementById("fallback").style.display = "none";

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");

function freshDay(seed) {
  return {
    rng: makeRng(seed),
    time: 0,
    hour: DAY.startHour,
    started: false,
    paused: false,
    panel: null,
    spot: 0,
    coins: 40,
    earned: 0,
    catches: 0,
    rareCatches: 0,
    bestKg: 0,
    cooler: [],
    log: [],
    gear: { rod: 0, line: 0, lure: 0, cooler: 0 },
    fish: createFishing(),
    ambient: [],
    buttons: [],
    mouse: { x: 0, y: 0 },
    input: { left: false, right: false, reeling: false },
    rodTip: null,
    catchCardT: 0,
    catchIsRecord: false,
    muted: false,
    prevPhase: "aim",
  };
}

const g = freshDay(shotMode ? 20261213 : (Date.now() % 2147483647));
Object.defineProperty(g, "coolerCap", { get() { return COOLER_CAPACITY[g.gear.cooler]; } });

function seedAmbient() {
  g.ambient = [];
  const table = SPOTS[g.spot].table;
  for (let i = 0; i < 9; i++) {
    const id = table[i % table.length][0];
    g.ambient.push({
      id,
      x: 520 + g.rng() * 700,
      y: 470 + g.rng() * 200,
      dir: g.rng() < 0.5 ? -1 : 1,
      speed: 22 + g.rng() * 38,
      size: 17 + g.rng() * 20,
      phase: g.rng() * Math.PI * 2,
    });
  }
}
seedAmbient();

function updateAmbient(dt) {
  const f = g.fish;
  g.ambient.forEach((fish, i) => {
    const curious = i === 0 && (f.phase === "wait" || f.phase === "bite");
    if (curious) {
      const tx = f.bobber.x - 46;
      const ty = f.castTo.y + 44;
      fish.dir = tx >= fish.x ? 1 : -1;
      fish.x += clamp(tx - fish.x, -1, 1) * 52 * dt;
      fish.y += clamp(ty - fish.y, -1, 1) * 34 * dt;
      return;
    }
    fish.x += fish.dir * fish.speed * dt;
    if (fish.x < 478) { fish.x = 478; fish.dir = 1; }
    if (fish.x > 1246) { fish.x = 1246; fish.dir = -1; }
  });
}

function sellCooler() {
  if (g.cooler.length === 0) { sfx.denied(); return; }
  const value = g.cooler.reduce((sum, c) => sum + c.coins, 0);
  g.coins += value;
  g.earned += value;
  g.cooler = [];
  sfx.coin();
}

function buyGear(id) {
  const gear = GEAR.find((entry) => entry.id === id);
  const level = g.gear[id];
  if (!gear || level >= gear.levels.length - 1) return;
  const price = gear.prices[level + 1];
  if (g.coins < price) { sfx.denied(); return; }
  g.coins -= price;
  g.gear[id] += 1;
  sfx.buy();
}

function endDay() {
  if (g.panel === "summary") return;
  sellCoolerSilent();
  g.panel = "summary";
  resetCast(g);
  sfx.bell();
}

function sellCoolerSilent() {
  const value = g.cooler.reduce((sum, c) => sum + c.coins, 0);
  g.coins += value;
  g.earned += value;
  g.cooler = [];
}

function restartDay() {
  const seed = Date.now() % 2147483647;
  const muted = g.muted;
  Object.assign(g, freshDay(seed));
  g.muted = muted;
  setMuted(muted);
  g.started = true;
  seedAmbient();
}

function setSpot(index) {
  if (index === g.spot) return;
  if (!["aim", "caught", "lost"].includes(g.fish.phase)) return;
  g.spot = index;
  resetCast(g);
  seedAmbient();
  sfx.plop();
}

function runAction(action, data) {
  if (action === "panel") { g.panel = g.panel === data ? null : data; sfx.nibble(); }
  else if (action === "close-panel") g.panel = null;
  else if (action === "sell") sellCooler();
  else if (action === "buy") buyGear(data);
  else if (action === "end-day") endDay();
  else if (action === "restart") restartDay();
  else if (action === "spot") setSpot(data);
  else if (action === "mute") { g.muted = !g.muted; setMuted(g.muted); }
}

function pressAction() {
  if (!g.started) { g.started = true; sfx.bell(); return; }
  if (g.panel || g.paused) return;
  const phase = g.fish.phase;
  if (phase === "aim") {
    if (g.cooler.length >= g.coolerCap) { g.panel = "shop"; sfx.denied(); return; }
    startCharge(g);
  } else if (phase === "bite" || phase === "wait") {
    strike(g);
  } else if (phase === "caught") {
    // A full cooler goes straight to the shop instead of a cast that cannot keep its fish.
    if (g.cooler.length >= g.coolerCap) { g.panel = "shop"; resetCast(g); }
    else resetCast(g);
  } else if (phase === "reel") {
    g.input.reeling = true;
  }
}

function releaseAction() {
  if (g.fish.phase === "charge") releaseCast(g);
  g.input.reeling = false;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.w,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.h,
  };
}

canvas.addEventListener("pointermove", (event) => {
  g.mouse = canvasPoint(event);
  if (g.started && !g.panel && g.fish.phase === "aim") {
    g.fish.aimX = clamp(g.mouse.x, 585, 1185);
  }
});

canvas.addEventListener("pointerdown", (event) => {
  g.mouse = canvasPoint(event);
  const hit = [...g.buttons].reverse().find((b) =>
    g.mouse.x >= b.x && g.mouse.x <= b.x + b.w && g.mouse.y >= b.y && g.mouse.y <= b.y + b.h);
  if (hit) { runAction(hit.action, hit.data); return; }
  pressAction();
});

window.addEventListener("pointerup", releaseAction);

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "arrowleft" || key === "a") g.input.left = true;
  if (key === "arrowright" || key === "d") g.input.right = true;
  if (event.repeat) return;
  if (key === " " || key === "spacebar") {
    event.preventDefault();
    if (g.fish.phase === "reel" && g.started && !g.panel) g.input.reeling = true;
    else pressAction();
  }
  else if (key === "l") runAction("panel", "log");
  else if (key === "b") runAction("panel", "shop");
  else if (key === "escape") g.panel = null;
  else if (key === "s" && g.panel) sellCooler();
  else if (key === "e" && g.started && g.panel !== "summary") endDay();
  else if (key === "r" && g.panel === "summary") restartDay();
  else if (key === "p" && g.started) g.paused = !g.paused;
  else if (key === "m") runAction("mute");
  else if (["1", "2", "3"].includes(key)) setSpot(Number(key) - 1);
});

window.addEventListener("keyup", (event) => {
  const key = event.key.toLowerCase();
  if (key === "arrowleft" || key === "a") g.input.left = false;
  if (key === "arrowright" || key === "d") g.input.right = false;
  if (key === " " || key === "spacebar") releaseAction();
});

// Screenshot staging: ?shot=cover|bite|log|shop arranges a real, playable state
// (seeded, clock held) so the maker's screenshots show the game at its best.
function stageShot(name) {
  g.started = true;
  const sample = [
    { id: "ember-koi", kg: 1.24, coins: 37, rarity: 2, spot: "Pier Shallows" },
    { id: "kelp-perch", kg: 0.86, coins: 22, rarity: 2, spot: "Kelp Edge" },
    { id: "glass-tetra", kg: 0.31, coins: 26, rarity: 3, spot: "Kelp Edge" },
    { id: "moon-minnow", kg: 0.22, coins: 3, rarity: 1, spot: "Pier Shallows" },
    { id: "lantern-eel", kg: 1.47, coins: 94, rarity: 3, spot: "Kelp Edge" },
    { id: "crown-salmon", kg: 2.84, coins: 165, rarity: 4, spot: "Deep Channel" },
    { id: "star-puffer", kg: 0.58, coins: 75, rarity: 4, spot: "Pier Shallows" },
  ];
  if (name === "cover") {
    g.hour = 17.85;
    g.spot = 1;
    g.coins = 186;
    g.earned = 142;
    g.catches = 7;
    g.rareCatches = 3;
    g.bestKg = 2.84;
    g.log = sample;
    g.cooler = sample.slice(3);
    g.gear = { rod: 1, line: 1, lure: 1, cooler: 1 };
    seedAmbient();
    g.fish.phase = "reel";
    g.fish.prize = { id: "crown-salmon", kg: 2.84, coins: 165, rarity: 4 };
    g.fish.bobber = { x: 812, y: 404, vx: 0, vy: 0 };
    g.fish.reel = {
      progress: 0.62, tension: 0.66, strain: 0, fishX: 812, fishY: 452,
      runDir: 1, runT: 1, surge: "telegraph", surgeT: 0.6, jumpT: 0.34, tickT: 0,
    };
    burst(g, 812, 404, 22);
    ripple(g, 812, 404);
  } else if (name === "bite") {
    g.hour = 7.2;
    g.spot = 0;
    g.coins = 74;
    g.catches = 3;
    g.bestKg = 1.24;
    g.log = sample.slice(0, 3);
    g.cooler = sample.slice(0, 3);
    seedAmbient();
    g.fish.phase = "bite";
    g.fish.prize = { id: "ember-koi", kg: 1.24, coins: 37, rarity: 2 };
    g.fish.castTo = { x: 918, y: 405 };
    g.fish.bobber = { x: 918, y: 424, vx: 0, vy: 0 };
    g.fish.biteWindow = 0.8;
    burst(g, 918, 404, 18);
    ripple(g, 918, 404);
  } else if (name === "log") {
    g.hour = 18.4;
    g.spot = 2;
    g.coins = 231;
    g.earned = 260;
    g.catches = 9;
    g.rareCatches = 4;
    g.bestKg = 2.84;
    g.log = [...sample,
      { id: "abyss-lantern", kg: 1.92, coins: 365, rarity: 5, spot: "Deep Channel" },
      { id: "kelp-perch", kg: 1.05, coins: 27, rarity: 2, spot: "Kelp Edge" }];
    g.cooler = g.log.slice(5);
    g.gear = { rod: 2, line: 1, lure: 2, cooler: 1 };
    seedAmbient();
    g.panel = "log";
  } else if (name === "shop") {
    g.hour = 12.6;
    g.spot = 1;
    g.coins = 248;
    g.earned = 318;
    g.catches = 8;
    g.rareCatches = 3;
    g.bestKg = 2.84;
    g.log = sample;
    g.cooler = sample.slice(4);
    g.gear = { rod: 1, line: 2, lure: 1, cooler: 0 };
    seedAmbient();
    g.panel = "shop";
  }
}
if (shotMode) stageShot(shotMode);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  g.time += dt;
  if (!shotMode && g.started && !g.paused && g.panel !== "summary") {
    if (!g.panel) {
      g.hour += (dt / DAY.seconds) * (DAY.endHour - DAY.startHour);
      if (g.hour >= DAY.endHour) { g.hour = DAY.endHour; endDay(); }
      updateFishing(g, dt, g.input);
      if (g.fish.phase === "lost" && g.fish.messageT <= 0) resetCast(g);
      if (g.fish.phase === "caught" && g.prevPhase !== "caught") {
        g.catchCardT = 0;
        g.catchIsRecord = g.catches > 1 && g.fish.prize.kg >= g.bestKg;
      }
      g.prevPhase = g.fish.phase;
    }
    updateAmbient(dt);
  } else if (shotMode) {
    updateAmbient(dt * 0.4);
  }
  if (g.fish.phase === "caught") g.catchCardT += dt;
  g.buttons = [];
  drawScene(ctx, g);
  drawHud(ctx, g);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for the maker's own play-testing in the console.
window.lanternTide = { state: g, sellCooler, endDay, restartDay };
