// SLINGSHOT SURVEY — shots.js
// Staged screenshot states, driven by ?shot=start|aim|survey|end&seed=1.
// Each shot is a real game state (not a mock): the same code path the player
// sees, frozen at a moment that shows the game at its best.

export const SHOTS = ['start', 'aim', 'survey', 'end'];

export function shotFromUrl() {
  const q = new URLSearchParams(location.search);
  const shot = q.get('shot');
  if (!SHOTS.includes(shot)) return null;
  return { shot, seed: Number(q.get('seed') || 1) };
}

// Apply a staged state to a fresh game object. `game` is the object main.js
// builds (see main.js for its fields). Returns true when a shot was applied.
export function applyShot(game, shot) {
  const sysIdx = shot === 'survey' ? 3 : shot === 'end' ? 5 : 0;
  game.loadSystem(sysIdx, { silent: true });
  const S = game.state;
  if (shot === 'start') {
    // Title screen over system 1, mothership + aim hint visible.
    game.mode = 'title';
    game.log.add('Survey of the Shattered Belt begins.', 'info');
    game.log.add('SS Cartographer on station. 24 data cores to chart.', 'info');
    return true;
  }
  if (shot === 'aim') {
    // Mid-aim: full power drag toward the star, trajectory curving around it,
    // one core already collected, log showing the find.
    game.mode = 'playing';
    const m = S.sys.mothership;
    game.input.aiming = true;
    game.input.aimFrom = { x: m.x, y: m.y };
    game.input.aimTo = { x: 35, y: 460 };
    const core = S.cores[0];
    core.taken = true;
    S.coresGot = 1;
    S.score += 100;
    S.credits += 120;
    S.probesLeft = 4;
    S.probesUsed = 1;
    game.log.add(`CORE SECURED — ${core.label}. +100 pts, +120 cr.`, 'good');
    game.log.add('Slingshot window open around Ember.', 'info');
    game.log.add('Probe 1 away. Telemetry green.', 'info');
    game.banner('DRAG TO AIM — RELEASE TO LAUNCH', 'First core secured — keep going', '#6ee7ff');
    return true;
  }
  if (shot === 'survey') {
    // System 4 (Veil Nebula): probe mid-flight near the Maw, 3 of 4 cores in,
    // a x2 slingshot on the board, log full of finds.
    game.mode = 'playing';
    const m = S.sys.mothership;
    const probe = game.launchProbe(m.x + 40, m.y - 60, 300, -180, { silent: true });
    probe.x = 640; probe.y = 250; probe.vx = 320; probe.vy = 140;
    probe.trail = [];
    for (let i = 0; i < 60; i++) probe.trail.push({ x: 640 - i * 4.4, y: 250 - i * 2.1 + Math.sin(i * 0.3) * 8 });
    probe.combo = 2;
    S.cores[0].taken = true; S.cores[1].taken = true; S.cores[2].taken = true;
    S.coresGot = 3;
    S.score = 760; S.credits = 480; S.comboBest = 2;
    S.probesLeft = 5; S.probesUsed = 1;
    S.objective = 'One core left — then dock home to sell the data.';
    game.log.add('CORE SECURED — Nebula spore. It hums. +100 pts.', 'good');
    game.log.add('SLINGSHOT x2 around Halo! +100 pts.', 'good');
    game.log.add('CORE SECURED — Event-horizon echo. +100 pts.', 'good');
    game.log.add('WARNING: probe skimming the Maw\'s edge.', 'warn');
    game.log.add('CORE SECURED — Accretion shard. +100 pts.', 'good');
    game.banner('SLINGSHOT x2 — HALO', 'One core left in the Veil', '#6ee7ff');
    return true;
  }
  if (shot === 'end') {
    // Victory screen: all six systems charted, full stats.
    game.mode = 'won';
    S.score = 5310; S.credits = 3120; S.coresGot = 24; S.coresTotal = 24; S.time = 612;
    S.systemsDone = 6;
    S.cores.forEach((c) => { c.taken = true; });
    S.objective = 'All 24 cores charted — the Belt is complete.';
    game.finalRank = 'MASTER CARTOGRAPHER';
    game.log.add('CORE SECURED — THE LOST ARK. The survey is complete.', 'good');
    game.log.add('All 24 cores charted. The Belt has no more secrets.', 'good');
    game.log.add('SS Cartographer returning home. +200 par bonus.', 'good');
    return true;
  }
  return false;
}
