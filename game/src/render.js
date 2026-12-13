// render.js — paints Lantern Tide: sky, water, pier, angler, line, and every fish.
// All art is drawn with canvas paths at run time; the game ships no image files.

import { VIEW, SPOTS, SPECIES } from "./world.js";
import { ROD_TIP, AIM, clamp, lerp, idealPower } from "./fishing.js";

const SKY_KEYS = [
  { hour: 6,    top: "#5d7fb8", mid: "#f2a56b", low: "#ffd9a0", sea: "#2e6f8e", deep: "#123c55", sun: "#fff0c0" },
  { hour: 9,    top: "#4a90d9", mid: "#9fd3ef", low: "#e8f7ff", sea: "#2b84ad", deep: "#14506e", sun: "#fff7d6" },
  { hour: 13,   top: "#3d8fd1", mid: "#a5dcf2", low: "#eafaff", sea: "#2793b8", deep: "#155a76", sun: "#ffffff" },
  { hour: 17,   top: "#5a6fb4", mid: "#f0a868", low: "#ffd9a0", sea: "#2e6f8e", deep: "#123c55", sun: "#ffe9b0" },
  { hour: 19.5, top: "#2c2a55", mid: "#8a4a72", low: "#f28c5a", sea: "#274b6e", deep: "#0d2740", sun: "#ffb37a" },
];

function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(lerp(v, pb[i], t)));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function paletteAt(hour) {
  let i = 0;
  while (i < SKY_KEYS.length - 2 && hour > SKY_KEYS[i + 1].hour) i++;
  const a = SKY_KEYS[i];
  const b = SKY_KEYS[i + 1];
  const t = clamp((hour - a.hour) / (b.hour - a.hour), 0, 1);
  const out = {};
  for (const k of ["top", "mid", "low", "sea", "deep", "sun"]) out[k] = mixHex(a[k], b[k], t);
  return out;
}

export function drawScene(ctx, g) {
  const pal = paletteAt(g.hour);
  drawSky(ctx, g, pal);
  drawFarShore(ctx, g, pal);
  drawWater(ctx, g, pal);
  drawAmbientFish(ctx, g);
  drawSpotDressing(ctx, g);
  drawPier(ctx, g);
  drawAimGuide(ctx, g);
  drawAnglerAndRod(ctx, g);
  drawLineAndBobber(ctx, g);
  drawHookedFish(ctx, g);
  drawParticles(ctx, g);
  drawVignette(ctx, g);
}

function drawSky(ctx, g, pal) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.waterline);
  grad.addColorStop(0, pal.top);
  grad.addColorStop(0.62, pal.mid);
  grad.addColorStop(1, pal.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.waterline + 2);

  // The sun rides an arc from dawn (left) to dusk (right).
  const dayT = clamp((g.hour - 6) / 13.5, 0, 1);
  const sunX = lerp(190, 1120, dayT);
  const sunY = 330 - Math.sin(dayT * Math.PI) * 235;
  const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  glow.addColorStop(0, "rgba(255,240,200,0.85)");
  glow.addColorStop(0.25, "rgba(255,220,160,0.35)");
  glow.addColorStop(1, "rgba(255,220,160,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Drifting clouds, seeded so the harbour looks the same every visit.
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 263 + g.time * (4 + i)) % 1450) - 90;
    const cy = 52 + (i % 3) * 44 + Math.sin(i * 7.3) * 10;
    cloud(ctx, cx, cy, 0.7 + (i % 4) * 0.22);
  }
  // Gulls.
  ctx.strokeStyle = "rgba(40,60,80,0.7)";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 5; i++) {
    const bx = ((i * 317 + g.time * 17) % 1400) - 60;
    const by = 92 + i * 26 + Math.sin(g.time * 1.6 + i * 2) * 7;
    const flap = Math.sin(g.time * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
    ctx.stroke();
  }
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.ellipse(x, y, 58 * s, 17 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 34 * s, y + 5 * s, 38 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 36 * s, y + 4 * s, 42 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 2 * s, y - 11 * s, 36 * s, 15 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawFarShore(ctx, g, pal) {
  // Layered headlands and a lighthouse, kept soft so the water stays the subject.
  ctx.fillStyle = "rgba(58,92,120,0.55)";
  ctx.beginPath();
  ctx.moveTo(0, VIEW.waterline);
  ctx.quadraticCurveTo(240, 300, 520, 368);
  ctx.quadraticCurveTo(760, 318, 1010, 372);
  ctx.quadraticCurveTo(1160, 340, 1280, 380);
  ctx.lineTo(1280, VIEW.waterline);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(38,70,96,0.8)";
  ctx.beginPath();
  ctx.moveTo(880, VIEW.waterline);
  ctx.quadraticCurveTo(1050, 322, 1280, 388);
  ctx.lineTo(1280, VIEW.waterline);
  ctx.closePath();
  ctx.fill();
  // Lighthouse on the point.
  const lx = 1152;
  const ly = 356;
  ctx.fillStyle = "#f4ead8";
  ctx.fillRect(lx - 11, ly - 74, 22, 74);
  ctx.fillStyle = "#c94f4f";
  ctx.fillRect(lx - 11, ly - 58, 22, 13);
  ctx.fillRect(lx - 11, ly - 32, 22, 13);
  ctx.fillStyle = "#33414f";
  ctx.beginPath();
  ctx.moveTo(lx - 15, ly - 74);
  ctx.lineTo(lx, ly - 94);
  ctx.lineTo(lx + 15, ly - 74);
  ctx.closePath();
  ctx.fill();
  const lampGlow = ctx.createRadialGradient(lx, ly - 80, 2, lx, ly - 80, 60);
  lampGlow.addColorStop(0, "rgba(255,236,170,0.95)");
  lampGlow.addColorStop(1, "rgba(255,236,170,0)");
  ctx.fillStyle = lampGlow;
  ctx.fillRect(lx - 62, ly - 142, 124, 124);
  // A little sailboat crossing the bay.
  const boatX = 640 + Math.sin(g.time * 0.05) * 130;
  const boatY = VIEW.waterline - 8 + Math.sin(g.time * 1.3) * 2;
  ctx.fillStyle = "#6b4a2f";
  ctx.beginPath();
  ctx.moveTo(boatX - 26, boatY);
  ctx.lineTo(boatX + 26, boatY);
  ctx.lineTo(boatX + 16, boatY + 9);
  ctx.lineTo(boatX - 16, boatY + 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(255,252,244,0.95)";
  ctx.beginPath();
  ctx.moveTo(boatX, boatY - 44);
  ctx.lineTo(boatX, boatY - 2);
  ctx.lineTo(boatX + 22, boatY - 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(boatX - 3, boatY - 36);
  ctx.lineTo(boatX - 3, boatY - 2);
  ctx.lineTo(boatX - 18, boatY - 2);
  ctx.closePath();
  ctx.fill();
}

function drawWater(ctx, g, pal) {
  const grad = ctx.createLinearGradient(0, VIEW.waterline, 0, VIEW.h);
  grad.addColorStop(0, pal.sea);
  grad.addColorStop(0.35, mixHex("#1d5f7e", "#1d5f7e", 0));
  grad.addColorStop(1, pal.deep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, VIEW.waterline, VIEW.w, VIEW.h - VIEW.waterline);

  // Sun glitter path.
  const dayT = clamp((g.hour - 6) / 13.5, 0, 1);
  const sunX = lerp(190, 1120, dayT);
  ctx.fillStyle = "rgba(255,236,180,0.5)";
  for (let i = 0; i < 46; i++) {
    const yy = VIEW.waterline + 6 + i * 6.4;
    const spread = 26 + i * 3.4;
    const xx = sunX + Math.sin(i * 12.9898 + Math.floor(g.time * 2.2) * 0.7) * spread;
    const wdt = 12 + (i % 5) * 7;
    ctx.globalAlpha = 0.32 - i * 0.005;
    ctx.fillRect(xx - wdt / 2, yy, wdt, 2.4);
  }
  ctx.globalAlpha = 1;

  // Moving surface wavelets.
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  for (let row = 0; row < 4; row++) {
    const yy = VIEW.waterline + 10 + row * 26;
    ctx.beginPath();
    for (let x = 0; x <= VIEW.w; x += 16) {
      const y = yy + Math.sin(x * 0.028 + g.time * (1.6 + row * 0.3) + row * 2.1) * 2.6;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.globalAlpha = 0.5 - row * 0.1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Light rays slanting into the deep.
  ctx.fillStyle = "rgba(190,235,255,0.07)";
  for (let i = 0; i < 5; i++) {
    const rx = 560 + i * 150 + Math.sin(g.time * 0.4 + i) * 16;
    ctx.beginPath();
    ctx.moveTo(rx, VIEW.waterline);
    ctx.lineTo(rx + 52, VIEW.waterline);
    ctx.lineTo(rx + 150, VIEW.h);
    ctx.lineTo(rx + 40, VIEW.h);
    ctx.closePath();
    ctx.fill();
  }
  // Rising bubbles.
  ctx.strokeStyle = "rgba(220,245,255,0.55)";
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 22; i++) {
    const bx = 470 + ((i * 173) % 760);
    const by = VIEW.h - ((g.time * (14 + (i % 5) * 5) + i * 67) % 290);
    ctx.beginPath();
    ctx.arc(bx + Math.sin(g.time * 2 + i) * 4, by, 2 + (i % 3), 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawSpotDressing(ctx, g) {
  const spot = SPOTS[g.spot];
  if (spot.id === "shallows") {
    // Pale sand shelf and shells.
    ctx.fillStyle = "rgba(238,214,160,0.5)";
    ctx.beginPath();
    ctx.ellipse(860, 716, 520, 66, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,240,214,0.8)";
    for (let i = 0; i < 12; i++) {
      const sx = 560 + i * 58;
      ctx.beginPath();
      ctx.ellipse(sx, 692 + (i % 3) * 8, 7, 4, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spot.id === "kelp") {
    for (let i = 0; i < 9; i++) {
      const kx = 560 + i * 82;
      kelpStrand(ctx, kx, 720, 150 + (i % 4) * 42, g.time + i * 1.3);
    }
  } else {
    // Deep channel: dark rocks and glowing motes.
    ctx.fillStyle = "rgba(16,34,52,0.9)";
    for (let i = 0; i < 6; i++) {
      const rx = 540 + i * 132;
      ctx.beginPath();
      ctx.ellipse(rx, 724, 86, 44 + (i % 3) * 16, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 26; i++) {
      const mx = 500 + ((i * 211) % 740);
      const my = 470 + ((i * 97 + Math.floor(g.time * 9)) % 220);
      ctx.fillStyle = `rgba(150,230,255,${0.25 + 0.35 * Math.abs(Math.sin(g.time * 2 + i))})`;
      ctx.beginPath();
      ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function kelpStrand(ctx, x, baseY, height, phase) {
  ctx.strokeStyle = "rgba(38,130,74,0.85)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  for (let s = 1; s <= 5; s++) {
    const t = s / 5;
    ctx.lineTo(x + Math.sin(phase * 1.4 + t * 4) * 20 * t, baseY - height * t);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(84,180,104,0.8)";
  for (let s = 1; s <= 4; s++) {
    const t = s / 4;
    const lx = x + Math.sin(phase * 1.4 + t * 4) * 20 * t;
    ctx.beginPath();
    ctx.ellipse(lx + 11, baseY - height * t, 13, 5, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawFishShape(ctx, id, x, y, size, dir, opts = {}) {
  const sp = SPECIES[id];
  const wiggle = opts.wiggle ?? 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * size, size);
  ctx.rotate(opts.tilt ?? 0);
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  if (sp.pattern === "boot") {
    ctx.fillStyle = sp.body;
    ctx.beginPath();
    ctx.moveTo(-0.32, -0.55);
    ctx.lineTo(0.05, -0.55);
    ctx.lineTo(0.05, 0.18);
    ctx.quadraticCurveTo(0.55, 0.22, 0.62, 0.42);
    ctx.lineTo(0.62, 0.55);
    ctx.lineTo(-0.32, 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = sp.belly;
    ctx.fillRect(-0.32, 0.42, 0.94, 0.13);
    ctx.restore();
    return;
  }
  const tailSwing = Math.sin(wiggle) * 0.16;
  // Tail fin.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-0.78, 0);
  ctx.lineTo(-1.28, -0.52 + tailSwing);
  ctx.lineTo(-1.16, 0);
  ctx.lineTo(-1.28, 0.52 + tailSwing);
  ctx.closePath();
  ctx.fill();
  // Dorsal fin.
  ctx.beginPath();
  ctx.moveTo(-0.25, -0.42);
  ctx.quadraticCurveTo(0.15, -0.78, 0.45, -0.4);
  ctx.quadraticCurveTo(0.1, -0.3, -0.25, -0.42);
  ctx.fill();
  // Body.
  const bodyGrad = ctx.createLinearGradient(0, -0.55, 0, 0.55);
  bodyGrad.addColorStop(0, sp.body);
  bodyGrad.addColorStop(0.62, sp.body);
  bodyGrad.addColorStop(1, sp.belly);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  if (sp.pattern === "puffer") {
    ctx.ellipse(0, 0, 0.82, 0.72, 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(-0.85, 0);
    ctx.quadraticCurveTo(-0.3, -0.58, 0.42, -0.44);
    ctx.quadraticCurveTo(0.95, -0.2, 1.0, 0);
    ctx.quadraticCurveTo(0.95, 0.22, 0.42, 0.46);
    ctx.quadraticCurveTo(-0.3, 0.58, -0.85, 0);
  }
  ctx.fill();
  // Patterns that make each species read at a glance.
  ctx.save();
  ctx.clip();
  if (sp.pattern === "stripes") {
    ctx.fillStyle = "rgba(20,70,36,0.55)";
    for (let i = 0; i < 4; i++) ctx.fillRect(-0.55 + i * 0.34, -0.6, 0.15, 1.2);
  } else if (sp.pattern === "patches") {
    ctx.fillStyle = "rgba(255,246,230,0.85)";
    ctx.beginPath(); ctx.ellipse(-0.25, -0.18, 0.34, 0.24, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0.38, 0.22, 0.26, 0.18, -0.3, 0, Math.PI * 2); ctx.fill();
  } else if (sp.pattern === "spots") {
    ctx.fillStyle = "rgba(120,40,60,0.5)";
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(-0.6 + (i % 4) * 0.36, -0.28 + Math.floor(i / 4) * 0.3, 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (sp.pattern === "shine") {
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.fillRect(-0.85, -0.1, 1.85, 0.16);
    ctx.fillStyle = "rgba(255,120,170,0.55)";
    ctx.fillRect(-0.85, 0.1, 1.85, 0.1);
  } else if (sp.pattern === "glow") {
    for (let i = 0; i < 5; i++) {
      const gx = -0.6 + i * 0.32;
      const glow = ctx.createRadialGradient(gx, 0.16, 0.01, gx, 0.16, 0.17);
      glow.addColorStop(0, "rgba(170,240,255,0.95)");
      glow.addColorStop(1, "rgba(170,240,255,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(gx, 0.16, 0.17, 0, Math.PI * 2); ctx.fill();
    }
    // The lantern stalk every deep fish carries.
    ctx.strokeStyle = sp.fin;
    ctx.lineWidth = 0.05;
    ctx.beginPath();
    ctx.moveTo(0.55, -0.42);
    ctx.quadraticCurveTo(0.95, -0.85, 1.18, -0.62);
    ctx.stroke();
    const lamp = ctx.createRadialGradient(1.2, -0.6, 0.01, 1.2, -0.6, 0.24);
    lamp.addColorStop(0, "rgba(255,244,180,1)");
    lamp.addColorStop(1, "rgba(255,244,180,0)");
    ctx.fillStyle = lamp;
    ctx.beginPath(); ctx.arc(1.2, -0.6, 0.24, 0, Math.PI * 2); ctx.fill();
  } else if (sp.pattern === "puffer") {
    ctx.strokeStyle = "rgba(160,110,20,0.8)";
    ctx.lineWidth = 0.045;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.74, Math.sin(a) * 0.64);
      ctx.lineTo(Math.cos(a) * 0.92, Math.sin(a) * 0.8);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath(); ctx.arc(-0.2, -0.25, 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0.3, 0.28, 0.09, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Pectoral fin, gill, eye, mouth.
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.ellipse(0.18, 0.2, 0.24, 0.11, 0.7 + Math.sin(wiggle * 1.3) * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(0,0,0,0.18)";
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  ctx.arc(0.42, 0, 0.34, -1.1, 1.1);
  ctx.stroke();
  ctx.fillStyle = "#16222e";
  ctx.beginPath(); ctx.arc(0.68, -0.14, 0.085, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath(); ctx.arc(0.71, -0.17, 0.032, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(22,34,46,0.7)";
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  ctx.arc(0.94, 0.08, 0.09, 0.4, 2.4);
  ctx.stroke();
  ctx.restore();
}

function drawAmbientFish(ctx, g) {
  for (const fish of g.ambient) {
    drawFishShape(ctx, fish.id, fish.x, fish.y + Math.sin(g.time * 2 + fish.phase) * 5,
      fish.size, fish.dir, { wiggle: g.time * 7 + fish.phase, alpha: 0.92 });
  }
}

function drawPier(ctx, g) {
  // Posts going into the water.
  ctx.fillStyle = "#5d4128";
  for (const px of [36, 150, 268, 386]) {
    ctx.fillRect(px, 396, 20, 240);
    ctx.fillStyle = "rgba(30,60,70,0.45)";
    ctx.fillRect(px, 470, 20, 166);
    ctx.fillStyle = "#5d4128";
  }
  // Deck planks with grain lines.
  ctx.fillStyle = "#8a6238";
  ctx.fillRect(0, 376, 452, 26);
  ctx.fillStyle = "#a1743f";
  ctx.fillRect(0, 376, 452, 8);
  ctx.strokeStyle = "rgba(70,45,20,0.55)";
  ctx.lineWidth = 2;
  for (let x = 34; x < 452; x += 42) {
    ctx.beginPath();
    ctx.moveTo(x, 378);
    ctx.lineTo(x - 6, 400);
    ctx.stroke();
  }
  ctx.fillStyle = "#6e4d2a";
  ctx.fillRect(0, 400, 452, 10);
  // Lantern post: the pier's namesake, lit brighter as the day fades.
  const dusk = clamp((g.hour - 15.5) / 4, 0.25, 1);
  ctx.fillStyle = "#4a3520";
  ctx.fillRect(64, 196, 10, 182);
  ctx.fillRect(64, 196, 52, 9);
  const lampX = 112;
  const lampY = 226;
  const glow = ctx.createRadialGradient(lampX, lampY, 4, lampX, lampY, 110);
  glow.addColorStop(0, `rgba(255,214,130,${0.75 * dusk})`);
  glow.addColorStop(1, "rgba(255,214,130,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(lampX - 112, lampY - 112, 224, 224);
  ctx.fillStyle = "#2e2a24";
  ctx.fillRect(lampX - 13, lampY - 18, 26, 36);
  ctx.fillStyle = "#ffd98a";
  ctx.fillRect(lampX - 9, lampY - 13, 18, 26);
  ctx.fillStyle = "#fff3cf";
  ctx.beginPath();
  ctx.ellipse(lampX, lampY, 5, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // Crate, bucket of bait, and the spot sign.
  ctx.fillStyle = "#9a6f3d";
  ctx.fillRect(150, 330, 56, 46);
  ctx.strokeStyle = "rgba(80,52,24,0.8)";
  ctx.lineWidth = 3;
  ctx.strokeRect(150, 330, 56, 46);
  ctx.beginPath();
  ctx.moveTo(150, 330); ctx.lineTo(206, 376);
  ctx.moveTo(206, 330); ctx.lineTo(150, 376);
  ctx.stroke();
  ctx.fillStyle = "#b84a4a";
  ctx.beginPath();
  ctx.moveTo(222, 342);
  ctx.lineTo(258, 342);
  ctx.lineTo(252, 376);
  ctx.lineTo(228, 376);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#7c2f2f";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(240, 342, 18, Math.PI, Math.PI * 2);
  ctx.stroke();
  // Cooler showing how full the day's catch is.
  const cap = g.coolerCap;
  ctx.fillStyle = "#e8f2f4";
  roundRect(ctx, 82, 338, 62, 38, 6);
  ctx.fill();
  ctx.fillStyle = "#3d8fa8";
  roundRect(ctx, 82, 330, 62, 14, 6);
  ctx.fill();
  ctx.fillStyle = "#1d4b5c";
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(`${g.cooler.length}/${cap}`, 113, 364);
  // Sign naming the spot.
  ctx.fillStyle = "#6e4d2a";
  ctx.fillRect(392, 300, 8, 78);
  ctx.fillStyle = "#8a6238";
  roundRect(ctx, 330, 262, 140, 42, 7);
  ctx.fill();
  ctx.strokeStyle = "rgba(60,38,16,0.9)";
  ctx.lineWidth = 2.5;
  roundRect(ctx, 330, 262, 140, 42, 7);
  ctx.stroke();
  ctx.fillStyle = "#ffedc9";
  ctx.font = "bold 16px Georgia, serif";
  ctx.fillText(SPOTS[g.spot].name, 400, 289);
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawAimGuide(ctx, g) {
  const f = g.fish;
  if (f.phase !== "aim" && f.phase !== "charge") return;
  const targetY = VIEW.waterline + 6;
  // Dashed cast arc preview.
  ctx.strokeStyle = "rgba(255,255,255,0.65)";
  ctx.lineWidth = 2.4;
  ctx.setLineDash([7, 8]);
  ctx.beginPath();
  ctx.moveTo(ROD_TIP.x, ROD_TIP.y);
  ctx.quadraticCurveTo((ROD_TIP.x + f.aimX) / 2, 120, f.aimX, targetY);
  ctx.stroke();
  ctx.setLineDash([]);
  // Target rings breathing on the water.
  const pulse = 1 + Math.sin(g.time * 4) * 0.12;
  ctx.strokeStyle = "#ffe28a";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(f.aimX, targetY + 4, 34 * pulse, 10 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,226,138,0.55)";
  ctx.beginPath();
  ctx.ellipse(f.aimX, targetY + 4, 54 * pulse, 15 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#fff3cf";
  ctx.font = "bold 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("aim", f.aimX, targetY - 22);
  if (f.phase === "charge") drawPowerMeter(ctx, g);
}

function drawPowerMeter(ctx, g) {
  const f = g.fish;
  const x = 470;
  const y = 636;
  const w = 340;
  const h = 22;
  ctx.fillStyle = "rgba(8,28,42,0.78)";
  roundRect(ctx, x - 14, y - 34, w + 28, 72, 12);
  ctx.fill();
  ctx.fillStyle = "#ffe9c4";
  ctx.font = "bold 16px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText("CAST POWER — release in the gold", x, y - 12);
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  const ideal = idealPower(f.aimX);
  ctx.fillStyle = "rgba(255,210,90,0.9)";
  ctx.fillRect(x + (ideal - 0.055) * w, y, 0.11 * w, h);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, "#57c785");
  grad.addColorStop(0.65, "#ffd25a");
  grad.addColorStop(1, "#f26d5a");
  ctx.fillStyle = grad;
  roundRect(ctx, x, y, Math.max(10, f.power * w), h, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(x + f.power * w - 2, y - 4, 4, h + 8);
}

function rodBend(g) {
  const f = g.fish;
  if (f.phase === "charge") return 0.25 + f.power * 0.5;
  if (f.phase === "reel" && f.reel) return 0.35 + f.reel.tension * 0.85;
  if (f.phase === "bite") return 0.55;
  if (f.phase === "wait") return 0.16 + Math.sin(g.time * 2.2) * 0.03;
  return 0.12;
}

function drawAnglerAndRod(ctx, g) {
  const f = g.fish;
  const bend = rodBend(g);
  const handX = 356;
  const handY = 322;
  const tipX = ROD_TIP.x + bend * 26;
  const tipY = ROD_TIP.y + bend * 44;
  g.rodTip = { x: tipX, y: tipY };

  // Legs and boots on the boards.
  ctx.fillStyle = "#33566b";
  ctx.fillRect(306, 336, 17, 38);
  ctx.fillRect(330, 336, 17, 38);
  ctx.fillStyle = "#4a3320";
  ctx.fillRect(300, 370, 28, 9);
  ctx.fillRect(326, 370, 28, 9);
  // Rain coat body, leaning into the fight.
  const lean = f.phase === "reel" ? bend * 7 : 0;
  ctx.fillStyle = "#e8a13c";
  ctx.beginPath();
  ctx.moveTo(296 - lean, 376);
  ctx.quadraticCurveTo(292 - lean, 300, 314 - lean, 282);
  ctx.quadraticCurveTo(340 - lean, 272, 352 - lean, 292);
  ctx.quadraticCurveTo(360 - lean, 330, 354 - lean, 376);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c97f24";
  ctx.fillRect(320 - lean, 292, 7, 84);
  // Head, rosy cheek, and the wide fishing hat.
  ctx.fillStyle = "#f2c49b";
  ctx.beginPath();
  ctx.arc(326 - lean, 262, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(240,120,110,0.55)";
  ctx.beginPath();
  ctx.arc(338 - lean, 270, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#20303c";
  ctx.beginPath();
  ctx.arc(336 - lean, 260, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a5a34";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(334 - lean, 270, 7, 0.2, 1.7);
  ctx.stroke();
  ctx.fillStyle = "#3f7d6b";
  ctx.beginPath();
  ctx.ellipse(324 - lean, 246, 34, 9, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(322 - lean, 238, 20, 13, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd98a";
  ctx.fillRect(304 - lean, 242, 38, 5);
  // Arms reaching to the rod grip.
  ctx.strokeStyle = "#e8a13c";
  ctx.lineWidth = 15;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(340 - lean, 302);
  ctx.quadraticCurveTo(352, 316, handX, handY);
  ctx.stroke();
  ctx.strokeStyle = "#d18c2c";
  ctx.beginPath();
  ctx.moveTo(332 - lean, 312);
  ctx.quadraticCurveTo(338, 330, handX - 16, handY + 14);
  ctx.stroke();
  ctx.fillStyle = "#f2c49b";
  ctx.beginPath(); ctx.arc(handX, handY, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(handX - 16, handY + 14, 8, 0, Math.PI * 2); ctx.fill();
  // The rod itself, bending with the load; guides along its length.
  ctx.strokeStyle = "#5d4128";
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(handX - 26, handY + 22);
  ctx.quadraticCurveTo(lerp(handX, tipX, 0.55), lerp(handY, tipY, 0.55) - 26 - bend * 10, tipX, tipY);
  ctx.stroke();
  ctx.strokeStyle = "#8a6238";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(handX - 26, handY + 22);
  ctx.quadraticCurveTo(lerp(handX, tipX, 0.55), lerp(handY, tipY, 0.55) - 26 - bend * 10, tipX, tipY);
  ctx.stroke();
  // Reel spool, spinning while you wind.
  ctx.fillStyle = "#33414f";
  ctx.beginPath();
  ctx.arc(handX - 8, handY + 18, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c9d6e2";
  ctx.beginPath();
  ctx.arc(handX - 8, handY + 18, 6, 0, Math.PI * 2);
  ctx.fill();
  const spin = g.input.reeling && f.phase === "reel" ? g.time * 22 : 0.8;
  ctx.strokeStyle = "#33414f";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(handX - 8, handY + 18);
  ctx.lineTo(handX - 8 + Math.cos(spin) * 15, handY + 18 + Math.sin(spin) * 15);
  ctx.stroke();
}

function drawLineAndBobber(ctx, g) {
  const f = g.fish;
  if (f.phase === "aim" || f.phase === "charge" || f.phase === "caught" || f.phase === "lost") return;
  const tip = g.rodTip || ROD_TIP;
  let endX = f.bobber.x;
  let endY = f.bobber.y;
  if (f.phase === "reel" && f.reel) {
    endX = f.reel.fishX;
    endY = fishDrawY(g);
  }
  const tension = f.phase === "reel" && f.reel ? f.reel.tension : 0.15;
  const sag = lerp(46, 4, clamp(tension, 0, 1));
  ctx.strokeStyle = tension > 0.82 ? "rgba(255,120,100,0.95)" : "rgba(255,255,255,0.88)";
  ctx.lineWidth = tension > 0.82 ? 2.4 : 1.7;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo((tip.x + endX) / 2, Math.max(tip.y, endY) + sag, endX, endY);
  ctx.stroke();
  if (f.phase === "reel") return;
  // Red-and-white bobber.
  ctx.save();
  ctx.translate(f.bobber.x, f.bobber.y);
  ctx.rotate(Math.sin(g.time * 3) * 0.14);
  ctx.fillStyle = "#e84a4a";
  ctx.beginPath();
  ctx.arc(0, 0, 10, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = "#8a2f2f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(0, -19);
  ctx.stroke();
  ctx.fillStyle = "#ffd25a";
  ctx.beginPath();
  ctx.arc(0, -20, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (f.phase === "bite") {
    // The plunge reads across the whole frame: a bold mark and a shockwave ring.
    ctx.fillStyle = "#ffdf5a";
    ctx.strokeStyle = "#7a4a00";
    ctx.lineWidth = 2;
    ctx.font = "900 64px Georgia, serif";
    ctx.textAlign = "center";
    const bounce = Math.abs(Math.sin(g.time * 10)) * 10;
    ctx.strokeText("!", f.bobber.x, f.bobber.y - 52 - bounce);
    ctx.fillText("!", f.bobber.x, f.bobber.y - 52 - bounce);
    ctx.strokeStyle = "rgba(255,223,90,0.85)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(f.bobber.x, VIEW.waterline + 8, 58 + Math.sin(g.time * 12) * 8, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function fishDrawY(g) {
  const r = g.fish.reel;
  if (!r) return 500;
  if (r.jumpT > 0) {
    const t = 1 - r.jumpT / 0.55;
    return VIEW.waterline - Math.sin(t * Math.PI) * 118;
  }
  return r.fishY;
}

function drawHookedFish(ctx, g) {
  const f = g.fish;
  if (f.phase !== "reel" || !f.reel || !f.prize) return;
  const r = f.reel;
  const y = fishDrawY(g);
  const size = 34 + f.prize.kg * 13;
  const dir = r.runDir > 0 ? 1 : -1;
  const tilt = r.jumpT > 0 ? (r.runDir > 0 ? -0.5 : 0.5) : Math.sin(g.time * 6) * 0.08;
  drawFishShape(ctx, f.prize.id, r.fishX, y, size, dir, { wiggle: g.time * 13, tilt });
  // Run direction arrow: the tell you counter with ← / →.
  if (r.surge !== "calm") {
    const ax = r.fishX + r.runDir * 86;
    const ay = Math.min(y, VIEW.waterline) - 58;
    ctx.fillStyle = r.surge === "surge" ? "#ff7a5c" : "#ffd25a";
    ctx.font = "900 40px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText(r.runDir > 0 ? "➜" : "⬅", ax, ay + Math.sin(g.time * 9) * 4);
    ctx.font = "bold 15px Georgia, serif";
    ctx.fillText(r.surge === "surge" ? "IT RUNS!" : "it leans…", ax, ay - 30);
  }
}

function drawParticles(ctx, g) {
  const f = g.fish;
  ctx.strokeStyle = "rgba(230,248,255,0.75)";
  ctx.lineWidth = 2.4;
  for (const r of f.ripples) {
    ctx.globalAlpha = clamp(r.life, 0, 1) * 0.8;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y + 4, r.r, r.r * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "rgba(235,250,255,0.95)";
  for (const p of f.splash) {
    ctx.globalAlpha = clamp(p.life * 1.8, 0, 1);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = "900 24px Georgia, serif";
  ctx.textAlign = "center";
  for (const t of f.floaters) {
    ctx.globalAlpha = clamp(t.life, 0, 1);
    ctx.fillStyle = t.color;
    ctx.strokeStyle = "rgba(8,28,42,0.8)";
    ctx.lineWidth = 4;
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

function drawVignette(ctx, g) {
  const grad = ctx.createRadialGradient(640, 350, 420, 640, 360, 860);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(4,18,28,0.34)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}
