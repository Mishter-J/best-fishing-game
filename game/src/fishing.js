// fishing.js — the cast → bite → reel heart of Lantern Tide.
// Pure state transitions: main.js feeds it input and time, render.js draws the result.

import { SPOTS, SPECIES, rollCatch } from "./world.js";
import { sfx } from "./audio.js";

export const ROD_TIP = { x: 438, y: 286 };
export const AIM = { minX: 585, maxX: 1185 };

export function createFishing() {
  return {
    phase: "aim",           // aim | charge | cast | wait | bite | reel | caught | lost
    aimX: 900,
    power: 0,
    powerDir: 1,
    bobber: { x: ROD_TIP.x, y: ROD_TIP.y, vx: 0, vy: 0 },
    castFrom: { x: ROD_TIP.x, y: ROD_TIP.y },
    castTo: { x: 900, y: 402 },
    castT: 0,
    perfectCast: false,
    waitT: 0,
    biteAt: 3,
    nibbleAt: 1.2,
    nibbles: 0,
    biteWindow: 0,
    prize: null,            // the rolled catch on the line
    reel: null,
    message: "",
    messageT: 0,
    splash: [],             // {x,y,vx,vy,life}
    ripples: [],            // {x,y,r,life}
    floaters: [],           // {x,y,text,life,color}
  };
}

export function idealPower(aimX) {
  return 0.18 + 0.74 * ((aimX - AIM.minX) / (AIM.maxX - AIM.minX));
}

export function startCharge(g) {
  if (g.fish.phase !== "aim") return;
  g.fish.phase = "charge";
  g.fish.power = 0;
  g.fish.powerDir = 1;
}

export function releaseCast(g) {
  const f = g.fish;
  if (f.phase !== "charge") return;
  const ideal = idealPower(f.aimX);
  const err = f.power - ideal;
  const rodSteady = 1 - g.gear.rod * 0.18;
  const landing = clamp(f.aimX + err * 300 * rodSteady + (g.rng() - 0.5) * 26 * rodSteady, 520, 1215);
  f.perfectCast = Math.abs(err) < 0.055;
  f.castFrom = { ...ROD_TIP };
  f.castTo = { x: landing, y: 402 + SPOTS[g.spot].depth * 10 };
  f.castT = 0;
  f.phase = "cast";
  sfx.cast();
  if (f.perfectCast) addFloater(g, landing, 360, "Perfect cast!", "#ffe28a");
}

export function strike(g) {
  const f = g.fish;
  if (f.phase === "bite") {
    const sp = SPECIES[f.prize.id];
    f.phase = "reel";
    f.reel = {
      progress: 0.16,
      tension: 0.25,
      strain: 0,
      fishX: f.bobber.x,
      fishY: 402 + 90 + SPOTS[g.spot].depth * 120,
      runDir: g.rng() < 0.5 ? -1 : 1,
      runT: 1.4 + g.rng(),
      surge: "calm",        // calm | telegraph | surge
      surgeT: 1.6 + g.rng() * 1.4,
      jumpT: 0,
      tickT: 0,
    };
    addFloater(g, f.bobber.x, 330, "Hooked!", "#b8ffd9");
    sfx.splash();
    burst(g, f.bobber.x, 404, 16);
    return;
  }
  if (f.phase === "wait") {
    loseFish(g, f.nibbles > 0 ? "Too soon — you scared it off." : "Nothing there yet. Wait for the plunge!");
  }
}

export function loseFish(g, text) {
  const f = g.fish;
  f.phase = "lost";
  f.message = text;
  f.messageT = 1.5;
  f.prize = null;
  f.reel = null;
  sfx.escape();
}

function landCatch(g) {
  const f = g.fish;
  const prize = f.prize;
  prize.spot = SPOTS[g.spot].name;
  prize.hour = g.hour;
  prize.perfect = f.perfectCast;
  g.cooler.push(prize);
  g.log.push(prize);
  g.catches += 1;
  g.bestKg = Math.max(g.bestKg, prize.kg);
  if (prize.rarity >= 3) g.rareCatches += 1;
  f.phase = "caught";
  f.messageT = 0;
  burst(g, 470, 404, 26);
  sfx.splash();
  sfx.catchFanfare(prize.rarity);
}

export function updateFishing(g, dt, input) {
  const f = g.fish;
  updateParticles(g, dt);
  if (f.messageT > 0) f.messageT -= dt;

  switch (f.phase) {
    case "aim":
      if (input.left) f.aimX = clamp(f.aimX - 420 * dt, AIM.minX, AIM.maxX);
      if (input.right) f.aimX = clamp(f.aimX + 420 * dt, AIM.minX, AIM.maxX);
      break;

    case "charge": {
      f.power += f.powerDir * dt * 0.95;
      if (f.power >= 1) { f.power = 1; f.powerDir = -1; }
      if (f.power <= 0) { f.power = 0; f.powerDir = 1; }
      break;
    }

    case "cast": {
      f.castT += dt / 0.85;
      const t = Math.min(1, f.castT);
      f.bobber.x = lerp(f.castFrom.x, f.castTo.x, t);
      f.bobber.y = lerp(f.castFrom.y, f.castTo.y, t) - Math.sin(t * Math.PI) * 150;
      if (t >= 1) {
        f.phase = "wait";
        f.waitT = 0;
        f.nibbles = 0;
        const spot = SPOTS[g.spot];
        const lureBoost = 1 + g.gear.lure * 0.22;
        const perfectBoost = f.perfectCast ? 1.45 : 1;
        f.biteAt = (2.2 + g.rng() * 4.2) / (spot.biteRate * lureBoost * perfectBoost);
        f.nibbleAt = f.biteAt * (0.35 + g.rng() * 0.3);
        f.prize = rollCatch(g.rng, spot, g.hour, g.gear.lure + (f.perfectCast ? 1 : 0));
        ripple(g, f.bobber.x, f.castTo.y);
        burst(g, f.bobber.x, f.castTo.y, 8);
        sfx.plop();
      }
      break;
    }

    case "wait": {
      f.waitT += dt;
      f.bobber.y = f.castTo.y + Math.sin(g.time * 2.4) * 3;
      if (f.waitT >= f.nibbleAt && f.waitT < f.biteAt) {
        f.nibbles += 1;
        f.nibbleAt = f.waitT + 0.7 + g.rng() * 0.9;
        ripple(g, f.bobber.x, f.castTo.y);
        addFloater(g, f.bobber.x + 14, f.castTo.y - 34, "…", "#dff4ff");
        sfx.nibble();
      }
      if (f.waitT >= f.biteAt) {
        f.phase = "bite";
        f.biteWindow = Math.max(0.62, 0.95 - SPECIES[f.prize.id].rarity * 0.06);
        burst(g, f.bobber.x, f.castTo.y, 14);
        ripple(g, f.bobber.x, f.castTo.y);
        sfx.bite();
      }
      break;
    }

    case "bite": {
      f.biteWindow -= dt;
      f.bobber.y = f.castTo.y + 16 + Math.sin(g.time * 30) * 3;
      if (f.biteWindow <= 0) loseFish(g, "It spat the hook. Strike on the plunge!");
      break;
    }

    case "reel": {
      const r = f.reel;
      const sp = SPECIES[f.prize.id];
      const lineFactor = 1 + g.gear.line * 0.28;
      // The fish telegraphs a surge by leaning, then runs. Reading it beats mashing.
      r.surgeT -= dt;
      if (r.surge === "calm" && r.surgeT <= 0) { r.surge = "telegraph"; r.surgeT = 0.65; }
      else if (r.surge === "telegraph" && r.surgeT <= 0) {
        r.surge = "surge";
        r.surgeT = 0.85 + g.rng() * 0.6;
        r.runDir = g.rng() < 0.5 ? -1 : 1;
        burst(g, r.fishX, 404, 10);
        sfx.splash();
      } else if (r.surge === "surge" && r.surgeT <= 0) {
        r.surge = "calm";
        r.surgeT = Math.max(0.9, 2.3 - sp.fight - g.rng());
      }
      const countered = (r.runDir < 0 && input.left) || (r.runDir > 0 && input.right);
      if (input.reeling) {
        const surgeDrag = r.surge === "surge" ? 0.32 : 1;
        r.progress += dt * Math.max(0.07, 0.2 - sp.fight * 0.055) * surgeDrag * (1 + g.gear.rod * 0.12);
        let tensionGain = (0.5 + sp.fight * 0.55) / lineFactor;
        if (r.surge === "surge") tensionGain *= countered ? 1.15 : 1.85;
        r.tension += dt * tensionGain;
        r.tickT -= dt;
        if (r.tickT <= 0) { r.tickT = 0.09; sfx.reelTick(); }
      } else {
        r.tension -= dt * 0.95;
        r.progress -= dt * (r.surge === "surge" ? 0.085 : 0.04) * (0.6 + sp.fight * 0.5);
      }
      r.tension = clamp(r.tension, 0, 1.15);
      if (r.tension >= 1) {
        r.strain += dt;
        if (r.strain > 0.4) { sfx.snap(); loseFish(g, "Snap! The line gave way — ease off in the red."); break; }
      } else {
        r.strain = Math.max(0, r.strain - dt * 2);
      }
      // Fish position: drawn toward the pier as progress grows, darting as it runs.
      const homeX = lerp(f.bobber.x, 500, r.progress);
      r.fishX += ((homeX + r.runDir * (r.surge === "surge" ? 70 : 22)) - r.fishX) * Math.min(1, dt * 3);
      const depthY = 402 + 70 + SPOTS[g.spot].depth * 130;
      r.fishY += ((lerp(depthY, 430, r.progress)) - r.fishY) * Math.min(1, dt * 2.5);
      if (r.jumpT > 0) r.jumpT -= dt;
      else if (r.surge === "surge" && r.progress > 0.45 && g.rng() < dt * 0.8) r.jumpT = 0.55;
      f.bobber.x = r.fishX;
      f.bobber.y = 404 + Math.sin(g.time * 9) * 4;
      if (r.progress <= 0) { loseFish(g, "Slack line — it shook free."); break; }
      if (r.progress >= 1) landCatch(g);
      break;
    }

    case "caught":
    case "lost":
      break;
  }
}

export function resetCast(g) {
  const f = g.fish;
  f.phase = "aim";
  f.prize = null;
  f.reel = null;
  f.power = 0;
  f.bobber = { x: ROD_TIP.x, y: ROD_TIP.y, vx: 0, vy: 0 };
}

export function burst(g, x, y, n) {
  for (let i = 0; i < n; i++) {
    g.fish.splash.push({
      x, y,
      vx: (g.rng() - 0.5) * 190,
      vy: -(60 + g.rng() * 190),
      life: 0.45 + g.rng() * 0.4,
    });
  }
}

export function ripple(g, x, y) {
  g.fish.ripples.push({ x, y, r: 6, life: 1.1 });
}

export function addFloater(g, x, y, text, color) {
  g.fish.floaters.push({ x, y, text, color, life: 1.4 });
}

function updateParticles(g, dt) {
  const f = g.fish;
  for (const p of f.splash) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 620 * dt;
  }
  f.splash = f.splash.filter((p) => p.life > 0);
  for (const r of f.ripples) { r.life -= dt; r.r += 46 * dt; }
  f.ripples = f.ripples.filter((r) => r.life > 0);
  for (const t of f.floaters) { t.life -= dt; t.y -= 26 * dt; }
  f.floaters = f.floaters.filter((t) => t.life > 0);
}

export function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
