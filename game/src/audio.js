// SLINGSHOT SURVEY — audio.js
// All sound is synthesized with WebAudio: no audio files, no network.
// A quiet ambient drone under the game, short blips for game events.

let ctx = null;
let muted = false;
let drone = null;

export function isMuted() { return muted; }
export function toggleMute() {
  muted = !muted;
  if (drone) drone.gain.gain.value = muted ? 0 : 0.05;
  return muted;
}

export function ensureAudio() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  if (ctx && !drone) startDrone();
  return ctx;
}

function startDrone() {
  const g = ctx.createGain();
  g.gain.value = muted ? 0 : 0.05;
  g.connect(ctx.destination);
  const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.5;
  const o3 = ctx.createOscillator(); o3.type = 'triangle'; o3.frequency.value = 110.3;
  const g3 = ctx.createGain(); g3.gain.value = 0.25;
  o1.connect(g); o2.connect(g); o3.connect(g3); g3.connect(g);
  o1.start(); o2.start(); o3.start();
  drone = { gain: g };
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol || 0.15, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol, low) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = low || 1200;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol || 0.2, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  launch() { noise(0.35, 0.25, 900); tone(180, 0.3, 'sine', 0.12, 420); },
  core() { tone(660, 0.12, 'sine', 0.16); setTimeout(() => tone(880, 0.14, 'sine', 0.16), 90); setTimeout(() => tone(1320, 0.22, 'sine', 0.14), 180); },
  assist(combo) { tone(520 + combo * 90, 0.18, 'triangle', 0.14, 780 + combo * 90); },
  bounce() { tone(240, 0.1, 'square', 0.08, 160); },
  lost() { noise(0.5, 0.3, 500); tone(220, 0.5, 'sawtooth', 0.1, 55); },
  dock() { tone(440, 0.12, 'sine', 0.14); setTimeout(() => tone(660, 0.2, 'sine', 0.14), 110); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.15), i * 130)); },
  click() { tone(700, 0.05, 'sine', 0.08); },
  nudge() { noise(0.18, 0.15, 1600); },
};
