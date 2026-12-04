// SLINGSHOT SURVEY — physics.js
// Gravity, trajectory prediction, and collisions. One integrator drives both the
// live probe and the dotted aim preview, so what you see is what you get.

import { G, DT, MAX_SPEED, SUN_BURN, HOLE_CAPTURE, ASSIST_RING, ASSIST_MIN_SPEED_GAIN, ASTEROID_BOUNCE } from './config.js';

export function makeProbe(x, y, vx, vy) {
  return {
    x, y, vx, vy,
    alive: true, docked: false, lost: null, // 'burned' | 'captured' | 'adrift' | null
    trail: [],
    combo: 0, comboScore: 0,
    assisted: new Set(), // body names already slingshotted this flight
    nudged: false,
    age: 0,
    speedAtAssist: new Map(),
  };
}

export function gravityAt(bodies, x, y) {
  let ax = 0, ay = 0;
  for (const b of bodies) {
    const dx = b.x - x, dy = b.y - y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 0.001;
    const pull = (G * b.mass) / Math.max(d2, b.r * b.r * 0.25);
    ax += (dx / d) * pull;
    ay += (dy / d) * pull;
  }
  return { ax, ay };
}

// One fixed substep. Returns an event string when something notable happens:
// 'core:<index>' | 'burned' | 'captured' | 'docked' | 'adrift' | 'bounce' | 'assist:<name>' | null
export function stepProbe(probe, sys, cores, onEvent) {
  if (!probe.alive) return null;
  probe.age += DT;
  const { ax, ay } = gravityAt(sys.bodies, probe.x, probe.y);
  const speedBefore = Math.hypot(probe.vx, probe.vy);
  probe.vx += ax * DT;
  probe.vy += ay * DT;
  const sp = Math.hypot(probe.vx, probe.vy);
  if (sp > MAX_SPEED) { probe.vx *= MAX_SPEED / sp; probe.vy *= MAX_SPEED / sp; }
  probe.x += probe.vx * DT;
  probe.y += probe.vy * DT;
  probe.trail.push({ x: probe.x, y: probe.y });
  if (probe.trail.length > 220) probe.trail.shift();

  // Slingshot: passing close to a body while gaining speed.
  for (const b of sys.bodies) {
    if (b.kind === 'mothership') continue;
    const d = Math.hypot(b.x - probe.x, b.y - probe.y);
    if (d < b.r * ASSIST_RING && !probe.assisted.has(b.name)) {
      const gain = Math.hypot(probe.vx, probe.vy) - speedBefore;
      if (gain > ASSIST_MIN_SPEED_GAIN || Math.hypot(probe.vx, probe.vy) > speedBefore + 10) {
        probe.assisted.add(b.name);
        probe.combo += 1;
        const bonus = 50 * probe.combo;
        probe.comboScore += bonus;
        onEvent && onEvent('assist:' + b.name, { body: b.name, bonus, combo: probe.combo });
      }
    }
  }

  // Hazards and bodies.
  for (const b of sys.bodies) {
    const d = Math.hypot(b.x - probe.x, b.y - probe.y);
    if (b.kind === 'star' && d < b.r * SUN_BURN) { kill(probe, 'burned'); onEvent && onEvent('burned', { body: b.name }); return 'burned'; }
    if (b.kind === 'blackhole' && d < b.r * HOLE_CAPTURE) { kill(probe, 'captured'); onEvent && onEvent('captured', { body: b.name }); return 'captured'; }
    if (b.kind === 'asteroid' && d < b.r + 6) {
      // Elastic-ish bounce off the rock.
      const nx = (probe.x - b.x) / (d || 1), ny = (probe.y - b.y) / (d || 1);
      const dot = probe.vx * nx + probe.vy * ny;
      if (dot < 0) {
        probe.vx = (probe.vx - 2 * dot * nx) * ASTEROID_BOUNCE;
        probe.vy = (probe.vy - 2 * dot * ny) * ASTEROID_BOUNCE;
        probe.x = b.x + nx * (b.r + 7);
        probe.y = b.y + ny * (b.r + 7);
        onEvent && onEvent('bounce', { body: b.name });
      }
    }
    if ((b.kind === 'planet' || b.kind === 'star') && d < b.r + 5) {
      // Grazed a solid world: the probe is lost on impact (stars burn, planets crash).
      if (b.kind === 'planet') { kill(probe, 'crashed'); onEvent && onEvent('crashed', { body: b.name }); return 'crashed'; }
    }
  }

  // Cores.
  for (let i = 0; i < cores.length; i++) {
    const c = cores[i];
    if (c.taken) continue;
    if (Math.hypot(c.x - probe.x, c.y - probe.y) < 26) {
      c.taken = true;
      onEvent && onEvent('core:' + i, { core: c });
      return 'core:' + i;
    }
  }

  // Docking: slow and close to the mothership.
  const m = sys.mothership;
  const dm = Math.hypot(m.x - probe.x, m.y - probe.y);
  if (dm < 46 && Math.hypot(probe.vx, probe.vy) < 260) {
    probe.alive = false; probe.docked = true;
    onEvent && onEvent('docked', {});
    return 'docked';
  }
  // Adrift: far outside the map for a while.
  if (probe.x < -160 || probe.x > 1440 || probe.y < -160 || probe.y > 960) {
    kill(probe, 'adrift'); onEvent && onEvent('adrift', {}); return 'adrift';
  }
  return null;
}

function kill(probe, how) {
  probe.alive = false;
  probe.lost = how;
}

// Predict the flight path from a launch vector: same integrator, no events.
// Returns sampled points for the dotted aim line, plus the predicted outcome.
export function predictPath(sys, cores, sx, sy, vx, vy, steps = 900) {
  const ghost = makeProbe(sx, sy, vx, vy);
  const pts = [];
  let outcome = 'adrift';
  for (let i = 0; i < steps; i++) {
    const ev = stepProbe(ghost, sys, cores.map((c) => ({ ...c, taken: c.taken })), null);
    if (i % 4 === 0) pts.push({ x: ghost.x, y: ghost.y });
    if (!ghost.alive) {
      outcome = ghost.docked ? 'docked' : ghost.lost || 'adrift';
      break;
    }
    if (i === steps - 1) outcome = 'flying';
  }
  return { points: pts, outcome, endX: ghost.x, endY: ghost.y };
}
