// hud.js — everything the player reads: clock, coins, prompts, tension, log, shop.
// Panels register clickable buttons into g.buttons; main.js routes the clicks.

import { VIEW, SPOTS, SPECIES, GEAR, COOLER_CAPACITY, formatHour, goldenHour, dayGrade } from "./world.js";
import { drawFishShape, roundRect } from "./render.js";
import { clamp } from "./fishing.js";

const INK = "#ffe9c4";
const PANEL = "rgba(10,32,48,0.92)";
const GOLD = "#ffd25a";

function button(g, x, y, w, h, action, data) {
  g.buttons.push({ x, y, w, h, action, data });
}

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,210,90,0.55)";
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 18);
  ctx.stroke();
}

function drawButton(ctx, g, x, y, w, h, label, action, data, opts = {}) {
  const hover = g.mouse.x >= x && g.mouse.x <= x + w && g.mouse.y >= y && g.mouse.y <= y + h;
  ctx.fillStyle = opts.disabled ? "rgba(90,110,125,0.5)" : hover ? "#f2b84b" : "rgba(255,210,90,0.92)";
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = opts.disabled ? "#c8d4de" : "#3a2a08";
  ctx.font = `bold ${opts.size ?? 17}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, x + w / 2, y + h / 2 + 6);
  if (!opts.disabled) button(g, x, y, w, h, action, data);
}

export function drawHud(ctx, g) {
  drawTopBar(ctx, g);
  if (g.fish.phase === "reel") drawReelMeters(ctx, g);
  drawPrompt(ctx, g);
  if (g.fish.phase === "caught" && g.fish.prize) drawCatchCard(ctx, g);
  if (g.panel === "log") drawLogPanel(ctx, g);
  if (g.panel === "shop") drawShopPanel(ctx, g);
  if (g.panel === "summary") drawSummary(ctx, g);
  if (!g.started) drawMenu(ctx, g);
  if (g.paused && g.started && !g.panel) drawPaused(ctx, g);
}

function drawTopBar(ctx, g) {
  ctx.fillStyle = "rgba(8,28,42,0.82)";
  roundRect(ctx, 14, 12, 1252, 56, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,210,90,0.4)";
  ctx.lineWidth = 1.6;
  roundRect(ctx, 14, 12, 1252, 56, 14);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = "900 24px Georgia, serif";
  ctx.fillText("LANTERN TIDE", 30, 48);

  // Day clock with a little sun arc; golden hours glow.
  const clockX = 268;
  ctx.fillStyle = INK;
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText(`☀ ${formatHour(g.hour)}`, clockX, 48);
  if (goldenHour(g.hour) && g.started) {
    ctx.fillStyle = "#ffb35c";
    ctx.font = "bold 14px Georgia, serif";
    ctx.fillText("golden hour — rare fish bite!", clockX + 104, 47);
  }
  const dayT = clamp((g.hour - 6) / 13.5, 0, 1);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  roundRect(ctx, clockX, 54, 300, 6, 3);
  ctx.fill();
  ctx.fillStyle = GOLD;
  roundRect(ctx, clockX, 54, Math.max(6, 300 * dayT), 6, 3);
  ctx.fill();

  ctx.fillStyle = INK;
  ctx.font = "bold 20px Georgia, serif";
  ctx.fillText(`🪙 ${g.coins}`, 640, 48);
  ctx.fillText(`🎣 ${g.catches} caught`, 742, 48);
  ctx.fillText(`🧺 ${g.cooler.length}/${g.coolerCap}`, 902, 48);

  drawButton(ctx, g, 1006, 22, 76, 36, "Log [L]", "panel", "log", { size: 15 });
  drawButton(ctx, g, 1090, 22, 84, 36, "Shop [B]", "panel", "shop", { size: 15 });
  drawButton(ctx, g, 1182, 22, 70, 36, g.muted ? "🔇" : "🔊", "mute", null, { size: 16 });

  // Spot tabs under the bar: three places, three different days.
  SPOTS.forEach((spot, i) => {
    const x = 700 + i * 188;
    const active = i === g.spot;
    ctx.fillStyle = active ? "rgba(255,210,90,0.95)" : "rgba(8,28,42,0.72)";
    roundRect(ctx, x, 76, 180, 34, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,210,90,0.5)";
    ctx.lineWidth = 1.4;
    roundRect(ctx, x, 76, 180, 34, 10);
    ctx.stroke();
    ctx.fillStyle = active ? "#3a2a08" : INK;
    ctx.font = "bold 15px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(`${i + 1} · ${spot.name}`, x + 90, 98);
    button(g, x, 76, 180, 34, "spot", i);
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255,233,196,0.92)";
  ctx.font = "italic 15px Georgia, serif";
  ctx.fillText(SPOTS[g.spot].tagline, 30, 98);
}

const PROMPTS = {
  aim: "Move mouse / ← → to aim · HOLD Space or mouse to charge the cast",
  charge: "Release in the gold for a perfect cast!",
  cast: "…",
  wait: "Watch the bobber. Nibbles tease — strike only on the plunge!",
  bite: "STRIKE! Space / click — now!",
  reel: "HOLD to reel · release to ease tension · ← → counter its run",
  caught: "Space / click to cast again · L log · B shop",
  lost: "",
};

function drawPrompt(ctx, g) {
  if (!g.started || g.panel) return;
  const f = g.fish;
  let text = PROMPTS[f.phase] ?? "";
  if (f.phase === "lost") text = f.message;
  if (g.cooler.length >= g.coolerCap && f.phase === "aim") {
    text = "Cooler full! Open the Shop [B] and sell before you cast again.";
  }
  if (!text) return;
  ctx.font = "bold 20px Georgia, serif";
  const w = ctx.measureText(text).width + 44;
  const x = (VIEW.w - w) / 2;
  const y = f.phase === "reel" ? 586 : 664;
  ctx.fillStyle = f.phase === "bite" ? "rgba(160,60,10,0.92)" : "rgba(8,28,42,0.85)";
  roundRect(ctx, x, y, w, 40, 12);
  ctx.fill();
  ctx.strokeStyle = f.phase === "bite" ? "#ffdf5a" : "rgba(255,210,90,0.45)";
  ctx.lineWidth = 1.8;
  roundRect(ctx, x, y, w, 40, 12);
  ctx.stroke();
  ctx.fillStyle = f.phase === "bite" ? "#fff3cf" : INK;
  ctx.textAlign = "center";
  ctx.fillText(text, VIEW.w / 2, y + 27);
}

function drawReelMeters(ctx, g) {
  const r = g.fish.reel;
  if (!r) return;
  const x = 390;
  const w = 500;
  // Tension: green is safe, gold strains, red snaps.
  ctx.fillStyle = "rgba(8,28,42,0.88)";
  roundRect(ctx, x - 16, 632, w + 32, 74, 14);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("LINE TENSION", x, 654);
  ctx.textAlign = "right";
  ctx.fillText(r.tension > 0.82 ? "EASE OFF!" : r.surge === "surge" ? "IT RUNS — counter ← →" : "steady…", x + w, 654);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x, 660, w, 16, 8);
  ctx.fill();
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#57c785");
  grad.addColorStop(0.62, "#a8d95a");
  grad.addColorStop(0.8, "#ffd25a");
  grad.addColorStop(1, "#f2493a");
  ctx.fillStyle = grad;
  roundRect(ctx, x, 660, Math.max(12, clamp(r.tension, 0, 1) * w), 16, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + clamp(r.tension, 0, 1) * w - 2, 656, 4, 24);
  // Progress: how close the fish is to the boards.
  ctx.fillStyle = INK;
  ctx.font = "bold 14px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("🎣", x - 4, 700);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(ctx, x + 30, 688, w - 60, 10, 5);
  ctx.fill();
  ctx.fillStyle = "#7ad9f2";
  roundRect(ctx, x + 30, 688, Math.max(8, r.progress * (w - 60)), 10, 5);
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = "right";
  ctx.fillText("🐟", x + w + 2, 700);
}

function stars(rarity) {
  return "★".repeat(rarity) + "☆".repeat(5 - rarity);
}

function drawCatchCard(ctx, g) {
  const prize = g.fish.prize;
  const sp = SPECIES[prize.id];
  const w = 470;
  const h = 330;
  const x = (VIEW.w - w) / 2;
  const y = 150;
  const pop = 1 + Math.sin(Math.min(1, g.catchCardT * 3) * Math.PI) * 0.03;
  ctx.save();
  ctx.translate(VIEW.w / 2, y + h / 2);
  ctx.scale(pop, pop);
  ctx.translate(-VIEW.w / 2, -(y + h / 2));
  panelBox(ctx, x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.font = "900 30px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(prize.id === "old-boot" ? "…A BOOT." : "CAUGHT!", VIEW.w / 2, y + 46);
  // The fish itself, big enough to admire, dripping over the card.
  const bob = Math.sin(g.time * 3.2) * 6;
  drawFishShape(ctx, prize.id, VIEW.w / 2, y + 142 + bob, 92, 1, { wiggle: g.time * 9 });
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 34px Georgia, serif";
  ctx.fillText(sp.name, VIEW.w / 2, y + 238);
  ctx.fillStyle = GOLD;
  ctx.font = "24px Georgia, serif";
  ctx.fillText(stars(prize.rarity), VIEW.w / 2, y + 268);
  ctx.fillStyle = INK;
  ctx.font = "bold 21px Georgia, serif";
  ctx.fillText(`${prize.kg.toFixed(2)} kg · worth ${prize.coins} coins · ${prize.spot}`, VIEW.w / 2, y + 300);
  if (g.catchIsRecord) {
    ctx.fillStyle = "#ff9d5c";
    ctx.font = "900 19px Georgia, serif";
    ctx.fillText("✦ NEW DAY RECORD ✦", VIEW.w / 2, y + 74);
  }
  ctx.restore();
}

function coolerValue(g) {
  return g.cooler.reduce((sum, c) => sum + c.coins, 0);
}

function drawLogPanel(ctx, g) {
  const x = 330;
  const y = 96;
  const w = 620;
  const h = 540;
  panelBox(ctx, x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.font = "900 32px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("📖 Catch Log", x + 34, y + 52);
  ctx.fillStyle = INK;
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(`Day so far: ${g.earned + coolerValue(g)} coins of fish`, x + w - 34, y + 52);
  ctx.strokeStyle = "rgba(255,210,90,0.4)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 34, y + 70);
  ctx.lineTo(x + w - 34, y + 70);
  ctx.stroke();

  if (g.log.length === 0) {
    ctx.fillStyle = INK;
    ctx.font = "italic 20px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("No catches yet. The water is patient; be patient back.", x + w / 2, y + 180);
  }
  const rows = g.log.slice(-8).reverse();
  rows.forEach((c, i) => {
    const ry = y + 112 + i * 42;
    if (i % 2 === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      roundRect(ctx, x + 24, ry - 26, w - 48, 38, 8);
      ctx.fill();
    }
    drawFishShape(ctx, c.id, x + 78, ry - 6, 16, 1, { wiggle: g.time * 6 + i });
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 18px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(SPECIES[c.id].name, x + 112, ry);
    ctx.fillStyle = GOLD;
    ctx.font = "15px Georgia, serif";
    ctx.fillText(stars(c.rarity), x + 300, ry);
    ctx.fillStyle = INK;
    ctx.font = "16px Georgia, serif";
    ctx.fillText(`${c.kg.toFixed(2)} kg`, x + 378, ry);
    ctx.font = "15px Georgia, serif";
    ctx.fillText(c.spot.replace("Pier ", "").replace("Channel", "Ch."), x + 446, ry);
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffe28a";
    ctx.font = "bold 17px Georgia, serif";
    ctx.fillText(`${c.coins} 🪙`, x + w - 38, ry);
  });

  const footY = y + h - 96;
  ctx.fillStyle = INK;
  ctx.font = "bold 18px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(`Caught ${g.catches} · best ${g.bestKg.toFixed(2)} kg · rare ${g.rareCatches}`, x + 34, footY);
  ctx.fillText(`In cooler: ${g.cooler.length} fish worth ${coolerValue(g)} · banked ${g.earned} · purse ${g.coins} 🪙`, x + 34, footY + 28);
  drawButton(ctx, g, x + 34, y + h - 52, 250, 38, `Sell cooler (+${coolerValue(g)}) [S]`, "sell", null,
    { disabled: g.cooler.length === 0, size: 16 });
  drawButton(ctx, g, x + w - 184, y + h - 52, 150, 38, "Back [Esc]", "close-panel", null, { size: 16 });
}

function drawShopPanel(ctx, g) {
  const x = 300;
  const y = 96;
  const w = 680;
  const h = 540;
  panelBox(ctx, x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.font = "900 32px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("🏪 Harbor Shop", x + 34, y + 52);
  ctx.fillStyle = INK;
  ctx.font = "bold 20px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(`Purse: ${g.coins} 🪙`, x + w - 34, y + 52);
  ctx.strokeStyle = "rgba(255,210,90,0.4)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + 34, y + 70);
  ctx.lineTo(x + w - 34, y + 70);
  ctx.stroke();

  GEAR.forEach((gear, i) => {
    const ry = y + 96 + i * 86;
    const level = g.gear[gear.id];
    const maxed = level >= gear.levels.length - 1;
    const price = maxed ? null : gear.prices[level + 1];
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    roundRect(ctx, x + 24, ry, w - 48, 76, 12);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 21px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(`${gear.name}: ${gear.levels[level]}`, x + 44, ry + 32);
    // Level pips.
    for (let p = 0; p < gear.levels.length; p++) {
      ctx.fillStyle = p <= level ? GOLD : "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.arc(x + 48 + p * 22, ry + 56, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(255,233,196,0.85)";
    ctx.font = "italic 15px Georgia, serif";
    ctx.fillText(gear.blurb, x + 150, ry + 60);
    if (maxed) {
      ctx.fillStyle = GOLD;
      ctx.font = "900 18px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("BEST IN HARBOR", x + w - 130, ry + 46);
    } else {
      ctx.fillStyle = INK;
      ctx.font = "16px Georgia, serif";
      ctx.textAlign = "right";
      ctx.fillText(`next: ${gear.levels[level + 1]}`, x + w - 196, ry + 30);
      drawButton(ctx, g, x + w - 184, ry + 18, 140, 42, `Buy ${price} 🪙`, "buy", gear.id,
        { disabled: g.coins < price, size: 17 });
    }
  });

  drawButton(ctx, g, x + 34, y + h - 52, 270, 38, `Sell cooler (+${coolerValue(g)}) [S]`, "sell", null,
    { disabled: g.cooler.length === 0, size: 16 });
  drawButton(ctx, g, x + 318, y + h - 52, 168, 38, "End day [E]", "end-day", null, { size: 16 });
  drawButton(ctx, g, x + w - 170, y + h - 52, 136, 38, "Back [Esc]", "close-panel", null, { size: 16 });
}

function drawSummary(ctx, g) {
  const x = 340;
  const y = 92;
  const w = 600;
  const h = 548;
  panelBox(ctx, x, y, w, h);
  ctx.fillStyle = GOLD;
  ctx.font = "900 36px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("🌅 The Day Is Done", x + w / 2, y + 58);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 30px Georgia, serif";
  ctx.fillText(dayGrade(g.earned, g.catches), x + w / 2, y + 104);
  const lines = [
    [`Fish caught`, `${g.catches}`],
    [`Rare catches (★★★+)`, `${g.rareCatches}`],
    [`Heaviest fish`, `${g.bestKg.toFixed(2)} kg`],
    [`Coins earned selling`, `${g.earned} 🪙`],
    [`Purse at dusk`, `${g.coins} 🪙`],
  ];
  lines.forEach(([label, value], i) => {
    const ly = y + 156 + i * 44;
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    roundRect(ctx, x + 60, ly - 28, w - 120, 38, 9);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = "19px Georgia, serif";
    ctx.textAlign = "left";
    ctx.fillText(label, x + 84, ly);
    ctx.fillStyle = "#ffe28a";
    ctx.font = "bold 20px Georgia, serif";
    ctx.textAlign = "right";
    ctx.fillText(value, x + w - 84, ly);
  });
  const best = [...g.log].sort((a, b) => b.coins - a.coins)[0];
  if (best) {
    drawFishShape(ctx, best.id, x + w / 2, y + 428, 46, 1, { wiggle: g.time * 8 });
    ctx.fillStyle = INK;
    ctx.font = "italic 18px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(`Catch of the day: ${SPECIES[best.id].name}, ${best.kg.toFixed(2)} kg, ${best.coins} coins`, x + w / 2, y + 478);
  }
  drawButton(ctx, g, x + w / 2 - 130, y + h - 58, 260, 42, "Fish another day [R]", "restart", null, { size: 18 });
}

function drawMenu(ctx, g) {
  ctx.fillStyle = "rgba(6,22,36,0.45)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const x = 300;
  const y = 118;
  const w = 680;
  const h = 470;
  panelBox(ctx, x, y, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = GOLD;
  ctx.font = "900 58px Georgia, serif";
  ctx.fillText("LANTERN TIDE", x + w / 2, y + 82);
  ctx.fillStyle = INK;
  ctx.font = "italic 21px Georgia, serif";
  ctx.fillText("one pier, three spots, a single golden day", x + w / 2, y + 118);
  drawFishShape(ctx, "ember-koi", x + 150, y + 168, 44, 1, { wiggle: g.time * 8 });
  drawFishShape(ctx, "abyss-lantern", x + w - 150, y + 168, 44, -1, { wiggle: g.time * 8 + 2 });
  const how = [
    "🎯  Aim with the mouse, HOLD to charge, release in the gold to cast true.",
    "👀  Nibbles tease. When the bobber plunges and “!” flashes — STRIKE.",
    "🎣  HOLD to reel, release before the tension snaps, counter its run with ← →.",
    "📖  Log every catch, sell at the shop, upgrade rod, line, lure and cooler.",
    "🌅  Dawn and dusk are golden: rare fish bite. The day ends at 19:30.",
  ];
  ctx.font = "19px Georgia, serif";
  ctx.fillStyle = "#ffffff";
  how.forEach((line, i) => ctx.fillText(line, x + w / 2, y + 232 + i * 36));
  const pulse = 1 + Math.sin(g.time * 4) * 0.04;
  ctx.save();
  ctx.translate(x + w / 2, y + h - 52);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = GOLD;
  ctx.font = "900 26px Georgia, serif";
  ctx.fillText("Click or press Space to start fishing", 0, 0);
  ctx.restore();
}

function drawPaused(ctx, g) {
  ctx.fillStyle = "rgba(6,22,36,0.55)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = GOLD;
  ctx.font = "900 44px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("Paused", VIEW.w / 2, 350);
  ctx.fillStyle = INK;
  ctx.font = "20px Georgia, serif";
  ctx.fillText("Press P to return to the water", VIEW.w / 2, 390);
}
