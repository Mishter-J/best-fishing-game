// audio.js — tiny synthesized harbour sounds. No files, no network: WebAudio only.
// Every sound is a few oscillators or filtered noise, started on the first user gesture.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, freq = 900, delay = 0) {
  const ac = ensure();
  if (!ac) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t);
}

export const sfx = {
  cast() { noiseBurst(0.28, 0.05, 1600); },
  plop() { tone(420, 0.16, "sine", 0.14, 140); noiseBurst(0.12, 0.06, 700); },
  nibble() { tone(880, 0.07, "triangle", 0.05); },
  bite() { tone(1240, 0.12, "square", 0.05); tone(1560, 0.16, "square", 0.05, null, 0.09); },
  reelTick() { tone(2100, 0.03, "square", 0.018); },
  splash() { noiseBurst(0.3, 0.1, 600); },
  snap() { tone(900, 0.2, "sawtooth", 0.08, 120); },
  escape() { tone(520, 0.35, "triangle", 0.09, 220); },
  catchFanfare(rarity) {
    const base = [523, 659, 784, 1046];
    const notes = rarity >= 4 ? [...base, 1318, 1568] : base;
    notes.forEach((f, i) => tone(f, 0.22, "triangle", 0.1, null, i * 0.09));
  },
  coin() { tone(1568, 0.09, "square", 0.04); tone(2093, 0.16, "square", 0.04, null, 0.07); },
  buy() { sfx.coin(); tone(1046, 0.2, "triangle", 0.09, null, 0.12); },
  denied() { tone(196, 0.18, "square", 0.05); },
  bell() { tone(784, 0.7, "sine", 0.1); tone(1175, 0.5, "sine", 0.05, null, 0.02); },
};
