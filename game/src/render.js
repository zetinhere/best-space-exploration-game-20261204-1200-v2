// SLINGSHOT SURVEY — render.js
// Everything drawn on the canvas: nebula backdrop, parallax stars, bodies with
// glow and rings, the mothership, cores, the probe and its trail, the predicted
// trajectory, and the floating banners. The HUD and mission log are DOM.

import { W, H, PALETTE } from './config.js';

// Pre-rendered starfield layers (three depths) so the frame stays cheap.
const starLayers = [];
function makeStars(seed, count, sizeMax) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push({ x: rnd() * W, y: rnd() * H, r: 0.4 + rnd() * sizeMax, tw: rnd() * Math.PI * 2, sp: 0.5 + rnd() * 1.5 });
  }
  return arr;
}
starLayers.push(makeStars(11, 170, 1.0), makeStars(47, 90, 1.6), makeStars(83, 40, 2.4));

let nebulaCanvas = null;
function nebulaFor(hue, x, y, r) {
  if (!nebulaCanvas) {
    nebulaCanvas = document.createElement('canvas');
    nebulaCanvas.width = W; nebulaCanvas.height = H;
  }
  const c = nebulaCanvas.getContext('2d');
  c.clearRect(0, 0, W, H);
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `hsla(${hue}, 80%, 55%, 0.20)`);
  g.addColorStop(0.5, `hsla(${(hue + 40) % 360}, 70%, 45%, 0.10)`);
  g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  // A few drifting wisps, fixed per system.
  for (let i = 0; i < 5; i++) {
    const wx = x + Math.sin(i * 2.7) * r * 0.55, wy = y + Math.cos(i * 1.9) * r * 0.45;
    const wg = c.createRadialGradient(wx, wy, 0, wx, wy, r * 0.28);
    wg.addColorStop(0, `hsla(${(hue + 60 + i * 18) % 360}, 75%, 60%, 0.10)`);
    wg.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    c.fillStyle = wg;
    c.fillRect(0, 0, W, H);
  }
  return nebulaCanvas;
}

export function drawBackground(ctx, sys, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, PALETTE.bgTop);
  bg.addColorStop(0.55, PALETTE.bgMid);
  bg.addColorStop(1, PALETTE.bgBot);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(nebulaFor(sys.nebula.hue, sys.nebula.x, sys.nebula.y, sys.nebula.r), 0, 0);
  starLayers.forEach((layer, li) => {
    for (const s of layer) {
      const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * s.sp + s.tw));
      ctx.globalAlpha = a * (0.5 + li * 0.25);
      ctx.fillStyle = li === 2 ? '#cfe0ff' : '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.globalAlpha = 1;
}

export function drawBody(ctx, b, t) {
  if (b.kind === 'blackhole') {
    // Accretion disc: two tilted ellipses + photon ring + black heart.
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(-0.35);
    const disc = ctx.createRadialGradient(0, 0, b.r * 0.6, 0, 0, b.r * 2.6);
    disc.addColorStop(0, 'rgba(179, 136, 255, 0.55)');
    disc.addColorStop(0.5, 'rgba(255, 150, 80, 0.30)');
    disc.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.ellipse(0, 0, b.r * 2.6, b.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(220, 190, 255, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.12, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    return;
  }
  if (b.kind === 'asteroid') {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.x * 0.01);
    ctx.fillStyle = '#6b6258';
    ctx.beginPath();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const rr = b.r * (0.82 + 0.18 * Math.sin(i * 3.3 + b.y));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.arc(-b.r * 0.25, -b.r * 0.3, b.r * 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    return;
  }
  // Star / planet: glow, body gradient, bands or craters, optional ring.
  const glowR = b.r * (b.kind === 'star' ? 3.2 : 2.0);
  const glow = ctx.createRadialGradient(b.x, b.y, b.r * 0.4, b.x, b.y, glowR);
  glow.addColorStop(0, b.glow + '55');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(b.x, b.y, glowR, 0, Math.PI * 2); ctx.fill();

  const body = ctx.createRadialGradient(b.x - b.r * 0.3, b.y - b.r * 0.35, b.r * 0.1, b.x, b.y, b.r);
  body.addColorStop(0, b.core);
  body.addColorStop(0.7, shade(b.core, -0.25));
  body.addColorStop(1, shade(b.core, -0.55));
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();

  if (b.kind === 'star') {
    // Corona flicker.
    ctx.save();
    ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 3 + b.x);
    ctx.strokeStyle = b.glow;
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.15;
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * b.r * 1.05, b.y + Math.sin(a) * b.r * 1.05);
      ctx.lineTo(b.x + Math.cos(a) * b.r * 1.35, b.y + Math.sin(a) * b.r * 1.35);
      ctx.stroke();
    }
    ctx.restore();
  } else {
    // Planet bands.
    ctx.save();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = -2; i <= 2; i++) ctx.fillRect(b.x - b.r, b.y + i * b.r * 0.36, b.r * 2, b.r * 0.13);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.arc(b.x + b.r * 0.35, b.y + b.r * 0.3, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(b.x - b.r * 0.4, b.y - b.r * 0.45, b.r * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (b.ring) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(-0.4);
    ctx.strokeStyle = 'rgba(220, 230, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.8, b.r * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(220, 230, 255, 0.22)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(0, 0, b.r * 2.05, b.r * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  // Gravity assist ring, faint.
  ctx.save();
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.10)';
  ctx.setLineDash([4, 8]);
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 2.1, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // Name label.
  ctx.fillStyle = 'rgba(223, 231, 255, 0.85)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(b.name.toUpperCase(), b.x, b.y + b.r + 18);
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, bl = n & 255;
  const f = amt < 0 ? 1 + amt : 1;
  r = Math.max(0, Math.min(255, Math.round(r * f + (amt > 0 ? (255 - r) * amt : 0))));
  g = Math.max(0, Math.min(255, Math.round(g * f + (amt > 0 ? (255 - g) * amt : 0))));
  bl = Math.max(0, Math.min(255, Math.round(bl * f + (amt > 0 ? (255 - bl) * amt : 0))));
  return `rgb(${r},${g},${bl})`;
}

export function drawMothership(ctx, m, t) {
  ctx.save();
  ctx.translate(m.x, m.y);
  const pulse = 0.6 + 0.4 * Math.sin(t * 2);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 64);
  glow.addColorStop(0, `rgba(110, 231, 255, ${0.25 * pulse})`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 64, 0, Math.PI * 2); ctx.fill();
  // Ring station.
  ctx.strokeStyle = '#8fa0cc';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#dfe7ff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
  // Spokes + hub.
  ctx.strokeStyle = '#8fa0cc';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + t * 0.25;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 8, Math.sin(a) * 8);
    ctx.lineTo(Math.cos(a) * 30, Math.sin(a) * 30);
    ctx.stroke();
  }
  ctx.fillStyle = '#6ee7ff';
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  // Docking beacon.
  ctx.fillStyle = `rgba(125, 255, 176, ${0.5 + 0.5 * pulse})`;
  ctx.beginPath(); ctx.arc(38, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(223, 231, 255, 0.85)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SS CARTOGRAPHER', m.x, m.y + 52);
}

export function drawCores(ctx, cores, t) {
  for (const c of cores) {
    if (c.taken) continue;
    const bob = Math.sin(t * 2 + c.x * 0.05) * 3;
    const pulse = 0.7 + 0.3 * Math.sin(t * 4 + c.y);
    const glow = ctx.createRadialGradient(c.x, c.y + bob, 2, c.x, c.y + bob, 30);
    glow.addColorStop(0, `rgba(255, 209, 102, ${0.5 * pulse})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.x, c.y + bob, 30, 0, Math.PI * 2); ctx.fill();
    // Diamond core.
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.rotate(Math.PI / 4 + Math.sin(t + c.x) * 0.15);
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.rect(-8, -8, 16, 16); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 241, 196, 0.9)';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DATA CORE', c.x, c.y + bob + 26);
  }
}

export function drawTrajectory(ctx, points, outcome) {
  if (!points || points.length < 2) return;
  const col = outcome === 'docked' ? 'rgba(125, 255, 176, 0.85)'
    : outcome === 'burned' || outcome === 'captured' || outcome === 'crashed' ? 'rgba(255, 93, 115, 0.85)'
    : PALETTE.trajectory;
  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 10]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  points.forEach((p, i) => { i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); });
  ctx.stroke();
  ctx.setLineDash([]);
  // End marker.
  const last = points[points.length - 1];
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(last.x, last.y, 4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawProbe(ctx, probe, t) {
  if (!probe || !probe.alive) return;
  // Trail.
  ctx.save();
  for (let i = 1; i < probe.trail.length; i++) {
    const a = i / probe.trail.length;
    ctx.strokeStyle = `rgba(110, 231, 255, ${a * 0.55})`;
    ctx.lineWidth = 1 + a * 2;
    ctx.beginPath();
    ctx.moveTo(probe.trail[i - 1].x, probe.trail[i - 1].y);
    ctx.lineTo(probe.trail[i].x, probe.trail[i].y);
    ctx.stroke();
  }
  ctx.restore();
  // Dart ship, rotated to velocity.
  const ang = Math.atan2(probe.vy, probe.vx);
  ctx.save();
  ctx.translate(probe.x, probe.y);
  ctx.rotate(ang);
  // Engine flame.
  const sp = Math.hypot(probe.vx, probe.vy);
  const flame = Math.min(18, 6 + sp * 0.02) * (0.8 + 0.4 * Math.sin(t * 30));
  ctx.fillStyle = 'rgba(255, 180, 80, 0.9)';
  ctx.beginPath();
  ctx.moveTo(-8, 3); ctx.lineTo(-8 - flame, 0); ctx.lineTo(-8, -3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#dfe7ff';
  ctx.beginPath();
  ctx.moveTo(12, 0); ctx.lineTo(-8, 6); ctx.lineTo(-4, 0); ctx.lineTo(-8, -6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6ee7ff';
  ctx.beginPath(); ctx.arc(2, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawAim(ctx, from, to, power) {
  // Slingshot band while dragging.
  ctx.save();
  ctx.strokeStyle = 'rgba(110, 231, 255, 0.7)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(to.x, to.y); ctx.stroke();
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath(); ctx.arc(to.x, to.y, 5, 0, Math.PI * 2); ctx.fill();
  // Power arc around the mothership.
  ctx.strokeStyle = power > 0.85 ? PALETTE.danger : PALETTE.accent;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(from.x, from.y, 44, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2); ctx.stroke();
  ctx.restore();
}

export function drawBanners(ctx, banners, t) {
  // Floating centre announcements, e.g. "CORE SECURED +100".
  ctx.save();
  ctx.textAlign = 'center';
  banners.forEach((b, i) => {
    const age = t - b.at;
    if (age < 0 || age > 2.2) return;
    const alpha = age < 0.2 ? age / 0.2 : age > 1.6 ? (2.2 - age) / 0.6 : 1;
    const y = 150 + i * 34 - age * 12;
    ctx.globalAlpha = alpha;
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillStyle = b.color || PALETTE.gold;
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 8;
    ctx.fillText(b.text, W / 2, y);
    ctx.shadowBlur = 0;
    if (b.sub) {
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(b.sub, W / 2, y + 22);
    }
  });
  ctx.restore();
}

export function drawAimHint(ctx, sys, t) {
  if (t % 2 < 1.4) return;
  ctx.save();
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = PALETTE.text;
  ctx.font = '500 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Drag from the ship to aim — release to launch', sys.mothership.x + 150, sys.mothership.y + 88);
  ctx.restore();
}
