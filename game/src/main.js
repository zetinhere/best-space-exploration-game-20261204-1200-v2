// SLINGSHOT SURVEY — main.js
// Game state machine, loop, and event wiring. Modes: title → playing →
// (systemClear | systemFail) → next system … → won. The probe flies only in
// 'playing'; everything else is a screen drawn over the frozen system.

import { W, H, DT, SUBSTEPS, LAUNCH_MIN, LAUNCH_MAX, CORE_SCORE, COMBO_BONUS, PROBE_BONUS, PAR_BONUS, CREDIT_PER_CORE, RANKS } from './config.js';
import { SYSTEMS, TOTAL_CORES } from './systems.js';
import { makeProbe, stepProbe, predictPath } from './physics.js';
import { drawBackground, drawBody, drawMothership, drawCores, drawTrajectory, drawProbe, drawAim, drawBanners, drawAimHint } from './render.js';
import { createInput, launchVector } from './input.js';
import { ensureAudio, toggleMute, isMuted, sfx } from './audio.js';
import { createLog, createHud } from './log.js';
import { shotFromUrl, applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const game = {
  mode: 'title',
  state: null,
  input: null,
  log: null,
  hud: null,
  banners: [],
  probe: null,
  preview: null, // { points, outcome } while aiming
  paused: false,
  t: 0,
  shake: 0,
};

function freshState(sysIdx) {
  const sys = SYSTEMS[sysIdx];
  return {
    sysIdx, sys,
    systemName: sys.name,
    cores: sys.cores.map((c) => ({ ...c, taken: false })),
    coresGot: 0, coresTotal: sys.cores.length,
    probesLeft: sys.probes, probesUsed: 0,
    score: game.state ? game.state.score : 0,
    credits: game.state ? game.state.credits : 0,
    combo: 0, comboBest: game.state ? game.state.comboBest : 0,
    time: 0, par: sys.par,
    systemsDone: game.state ? game.state.systemsDone : 0,
    objective: `Collect ${sys.cores.length} data cores, then dock home.`,
    over: false,
  };
}

game.loadSystem = function (idx, opts) {
  game.state = freshState(idx);
  game.probe = null;
  game.preview = null;
  game.banners = [];
  const S = game.state;
  if (!opts || !opts.silent) {
    game.log.clear();
    game.log.add(`${S.sys.name} — ${S.sys.sub}`, 'info');
    game.log.add(S.sys.intro, 'info');
    game.log.add(`Brief: ${S.sys.brief}`, 'info');
  }
  updateHud();
};

game.banner = function (text, sub, color) {
  game.banners.push({ text, sub: sub || '', color: color || '#ffd166', at: game.t });
  if (game.banners.length > 3) game.banners.shift();
};

function updateHud() {
  const S = game.state;
  if (!S) return;
  game.hud.set({
    systemName: `SYSTEM ${S.sysIdx + 1}/6 — ${S.sys.name}`,
    coresGot: S.coresGot, coresTotal: S.coresTotal,
    probesLeft: S.probesLeft, probesUsed: S.probesUsed,
    credits: S.credits, score: S.score,
    combo: game.probe && game.probe.alive ? game.probe.combo : 0,
    time: S.time, par: S.par,
    objective: S.objective,
  });
}

game.launchProbe = function (x, y, vx, vy, opts) {
  const S = game.state;
  game.probe = makeProbe(x, y, vx, vy);
  if (!opts || !opts.silent) {
    S.probesUsed += 1;
    S.probesLeft -= 1;
    sfx.launch();
    game.log.add(`Probe ${S.probesUsed} away — ${Math.round(Math.hypot(vx, vy))} px/s.`, 'info');
  }
  ensureAudio();
  return game.probe;
};

function onProbeEvent(ev, data) {
  const S = game.state;
  if (ev.startsWith('core:')) {
    const c = data.core;
    S.coresGot += 1;
    S.score += CORE_SCORE;
    S.credits += CREDIT_PER_CORE;
    game.shake = 6;
    sfx.core();
    game.banner('CORE SECURED', `${c.label}  ·  +${CORE_SCORE} pts  +${CREDIT_PER_CORE} cr`, '#ffd166');
    game.log.add(`CORE SECURED — ${c.label}. ${c.note}`, 'good');
    if (S.coresGot === S.coresTotal) {
      S.objective = 'All cores charted — dock at the Cartographer to sell the data.';
      game.log.add('All cores charted! Dock home to sell the survey data.', 'good');
    }
  } else if (ev.startsWith('assist:')) {
    S.score += data.bonus;
    sfx.assist(data.combo);
    game.banner(`SLINGSHOT x${data.combo}`, `Gravity assist around ${data.body}  ·  +${data.bonus} pts`, '#6ee7ff');
    game.log.add(`SLINGSHOT x${data.combo} around ${data.body}! +${data.bonus} pts.`, 'good');
  } else if (ev === 'bounce') {
    sfx.bounce();
  } else if (ev === 'docked') {
    const sold = S.coresGot * CREDIT_PER_CORE;
    sfx.dock();
    if (S.coresGot === S.coresTotal) {
      systemClear(sold);
    } else {
      game.log.add(`Probe docked — ${S.coresGot}/${S.coresTotal} cores aboard. +${sold} cr banked.`, 'info');
      game.probe = null;
      updateHud();
    }
  } else if (ev === 'burned' || ev === 'captured' || ev === 'crashed' || ev === 'adrift') {
    const why = { burned: `burned up in ${data.body || 'a sun'}`, captured: `fell into ${data.body || 'the Maw'}`, crashed: `crashed into ${data.body || 'a world'}`, adrift: 'drifted beyond recovery range' }[ev];
    sfx.lost();
    game.shake = 10;
    game.log.add(`PROBE LOST — ${why}. ${S.probesLeft} probe${S.probesLeft === 1 ? '' : 's'} left.`, 'bad');
    game.probe = null;
    if (S.probesLeft <= 0 && S.coresGot < S.coresTotal) systemFail();
    updateHud();
  }
}

function systemClear(sold) {
  const S = game.state;
  const probeBonus = S.probesLeft * PROBE_BONUS;
  const parBonus = S.time <= S.par ? PAR_BONUS : 0;
  S.score += probeBonus + parBonus;
  S.systemsDone += 1;
  game.mode = 'systemClear';
  game.clearStats = { sold, probeBonus, parBonus, score: S.score };
  sfx.win();
  game.banner('SYSTEM CHARTED', `${S.sys.name} complete`, '#7dffb0');
  game.log.add(`${S.sys.name} charted! Data sold +${sold} cr, probes bonus +${probeBonus}, ${parBonus ? 'par bonus +' + parBonus : 'over par — no time bonus'}.`, 'good');
  showScreen('clear');
  updateHud();
}

function systemFail() {
  game.mode = 'systemFail';
  sfx.lost();
  game.log.add(`${game.state.sys.name}: out of probes with cores uncharted. The survey stalls.`, 'bad');
  showScreen('fail');
}

function gameWon() {
  game.mode = 'won';
  const S = game.state;
  const rank = [...RANKS].reverse().find((r) => S.score >= r.min) || RANKS[0];
  game.finalRank = rank.title;
  sfx.win();
  game.log.add('SURVEY COMPLETE — all 24 cores charted. The Shattered Belt has no more secrets.', 'good');
  showScreen('won');
  updateHud();
}

// ---- screens (DOM overlays) ----
const screens = { title: $('screen-title'), clear: $('screen-clear'), fail: $('screen-fail'), won: $('screen-won'), pause: $('screen-pause') };
function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.add('hidden'));
  if (name && screens[name]) screens[name].classList.remove('hidden');
  if (name === 'clear') {
    const c = game.clearStats;
    $('clear-detail').textContent = `Data sold +${c.sold} cr  ·  Unused probes +${c.probeBonus} pts  ·  ${c.parBonus ? 'Par bonus +' + c.parBonus + ' pts' : 'Over par time'}  ·  Score ${c.score.toLocaleString('en-US')}`;
    $('clear-next').textContent = game.state.sysIdx + 1 < SYSTEMS.length ? 'NEXT SYSTEM →' : 'FINISH SURVEY →';
  }
  if (name === 'won') {
    const S = game.state;
    $('won-detail').textContent = `24/24 cores  ·  ${S.credits.toLocaleString('en-US')} credits earned  ·  ${Math.floor(S.time / 60)}:${String(Math.floor(S.time % 60)).padStart(2, '0')} mission time  ·  Rank: ${game.finalRank}`;
    $('won-score').textContent = S.score.toLocaleString('en-US');
  }
}

// ---- input hooks ----
function hooks() {
  return {
    canAim: () => game.mode === 'playing' && !game.probe && !game.paused,
    canNudge: () => game.mode === 'playing' && game.probe && game.probe.alive && !game.probe.nudged && game.probe.age > 0.4,
    shipPos: () => ({ x: game.state.sys.mothership.x, y: game.state.sys.mothership.y }),
    launch: (vx, vy) => {
      const m = game.state.sys.mothership;
      game.launchProbe(m.x + 34, m.y, vx, vy);
      game.preview = null;
    },
    nudge: (p) => {
      const pr = game.probe;
      if (!pr) return;
      const dx = p.x - pr.x, dy = p.y - pr.y;
      const d = Math.hypot(dx, dy) || 1;
      pr.vx += (dx / d) * 170;
      pr.vy += (dy / d) * 170;
      pr.nudged = true;
      sfx.nudge();
      game.log.add('Retro-nudge fired — one per probe, spend it well.', 'info');
    },
    onSpace: () => {
      ensureAudio();
      if (game.mode === 'title') startGame();
      else if (game.mode === 'playing' && !game.probe) {
        // Quick launch straight ahead at medium power.
        const m = game.state.sys.mothership;
        game.launchProbe(m.x + 34, m.y, 320, -60);
      }
    },
    onRestart: () => { if (game.mode === 'playing' || game.mode === 'systemFail') { game.loadSystem(game.state.sysIdx); game.mode = 'playing'; showScreen(null); } },
    onNext: () => advance(),
    onPause: () => {
      if (game.mode !== 'playing') return;
      game.paused = !game.paused;
      showScreen(game.paused ? 'pause' : null);
    },
    onMute: () => { const m = toggleMute(); $('mute-btn').textContent = m ? 'SOUND: OFF' : 'SOUND: ON'; },
    onConfirm: () => {
      if (game.mode === 'title') startGame();
      else if (game.mode === 'systemClear' || game.mode === 'systemFail') advance();
      else if (game.mode === 'won') restartAll();
    },
    onEscape: () => { if (game.mode === 'playing') { game.paused = !game.paused; showScreen(game.paused ? 'pause' : null); } },
  };
}

function advance() {
  if (game.mode === 'systemClear') {
    const next = game.state.sysIdx + 1;
    if (next >= SYSTEMS.length) { gameWon(); return; }
    game.loadSystem(next);
    game.mode = 'playing';
    showScreen(null);
    game.banner(`${SYSTEMS[next].name}`, SYSTEMS[next].sub, '#6ee7ff');
  } else if (game.mode === 'systemFail') {
    game.loadSystem(game.state.sysIdx);
    game.mode = 'playing';
    showScreen(null);
  }
}

function restartAll() {
  game.state = null;
  game.loadSystem(0);
  game.mode = 'playing';
  showScreen(null);
}

function startGame() {
  ensureAudio();
  sfx.click();
  game.loadSystem(0);
  game.mode = 'playing';
  showScreen(null);
}

// ---- main loop ----
let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!game.frozen) game.t += dt;
  const S = game.state;
  if (!S) return;

  if (game.mode === 'playing' && !game.paused && !game.frozen) {
    S.time += dt;
    // Aim preview while dragging.
    if (game.input.aiming && game.input.aimFrom && game.input.aimTo) {
      const v = launchVector(game.input.aimFrom, game.input.aimTo);
      if (v.power > 0.05) {
        const m = S.sys.mothership;
        game.preview = predictPath(S.sys, S.cores, m.x + 34, m.y, v.vx, v.vy);
      } else game.preview = null;
    } else game.preview = null;
    // Probe flight.
    if (game.probe && game.probe.alive) {
      acc += dt;
      const step = DT;
      while (acc >= step) {
        acc -= step;
        stepProbe(game.probe, S.sys, S.cores, onProbeEvent);
        if (!game.probe || !game.probe.alive) { acc = 0; break; }
      }
      if (game.probe) S.combo = game.probe.combo;
    }
    updateHud();
  }

  // ---- draw ----
  ctx.save();
  if (game.shake > 0.3) {
    ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
    game.shake *= 0.88;
  }
  drawBackground(ctx, S.sys, game.t);
  for (const b of S.sys.bodies) drawBody(ctx, b, game.t);
  drawMothership(ctx, S.sys.mothership, game.t);
  drawCores(ctx, S.cores, game.t);
  if (game.preview) drawTrajectory(ctx, game.preview.points, game.preview.outcome);
  if (game.input.aiming && game.input.aimFrom && game.input.aimTo) {
    const v = launchVector(game.input.aimFrom, game.input.aimTo);
    drawAim(ctx, game.input.aimFrom, game.input.aimTo, v.power);
  }
  drawProbe(ctx, game.probe, game.t);
  if (game.mode === 'playing' && !game.probe && !game.input.aiming && S.coresGot === 0 && S.probesUsed === 0) drawAimHint(ctx, S.sys, game.t);
  drawBanners(ctx, game.banners, game.t);
  ctx.restore();
  if (game.frozen) window.__shotReady = true;
}

// ---- boot ----
game.log = createLog($('log-list'));
game.hud = createHud({
  system: $('hud-system'), cores: $('hud-cores'), probes: $('hud-probes'),
  credits: $('hud-credits'), score: $('hud-score'), combo: $('hud-combo'),
  time: $('hud-time'), objective: $('hud-objective'),
});
game.loadSystem(0, { silent: true });
game.input = createInput(canvas, hooks());
$('start-btn').addEventListener('click', startGame);
$('clear-next').addEventListener('click', advance);
$('fail-retry').addEventListener('click', advance);
$('won-again').addEventListener('click', restartAll);
$('resume-btn').addEventListener('click', () => { game.paused = false; showScreen(null); });
$('mute-btn').addEventListener('click', () => { ensureAudio(); const m = toggleMute(); $('mute-btn').textContent = m ? 'SOUND: OFF' : 'SOUND: ON'; });
$('restart-btn').addEventListener('click', () => { if (game.mode === 'playing') { game.loadSystem(game.state.sysIdx); } });

// Staged screenshot? Freeze a real state and stop the loop's motion.
const shot = shotFromUrl();
if (shot) {
  applyShot(game, shot.shot);
  document.body.classList.add('shot');
  // Frozen frame: fixed time, banners mid-fade-in, HUD synced to staged state.
  game.frozen = true;
  game.t = 12;
  game.banners.forEach((b) => { b.at = 11.6; });
  if (shot.shot === 'aim') {
    // Frozen frame: compute the aim preview once (the live loop is paused).
    const v = launchVector(game.input.aimFrom, game.input.aimTo);
    const m = game.state.sys.mothership;
    game.preview = predictPath(game.state.sys, game.state.cores, m.x + 34, m.y, v.vx, v.vy);
  }
  updateHud();
  showScreen(shot.shot === 'start' ? 'title' : shot.shot === 'end' ? 'won' : null);
  requestAnimationFrame((now) => { last = now; frame(now); });
} else {
  showScreen('title');
  requestAnimationFrame(frame);
}
