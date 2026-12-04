// SLINGSHOT SURVEY — config.js
// One place for every tunable number: canvas size, physics, scoring, palette.
// The game world is exactly one screen (1280x800): every system fits it, so a
// screenshot always shows the whole map, the ship and the log at once.

export const W = 1280;
export const H = 800;

// Physics: semi-implicit Euler, fixed step, substeps per frame for stability.
export const DT = 1 / 120; // sim seconds per substep
export const SUBSTEPS = 4; // per rendered frame (=> 30 sim steps a frame at 60fps)
export const G = 2400000; // gravity constant (px^3 / s^2 per unit mass)
export const MAX_SPEED = 900; // px/s clamp, keeps the probe on screen
export const TRAIL_MAX = 220; // probe trail points kept

// Launch: drag from the mothership; power scales with drag length.
export const LAUNCH_MIN = 60; // px/s
export const LAUNCH_MAX = 620; // px/s
export const DRAG_MAX = 260; // px of drag for full power
export const NUDGE_SPEED = 170; // one mid-flight nudge per probe, px/s toward click
export const NUDGE_COOLDOWN = 0.4; // s after launch before a nudge works

// Bodies
export const SUN_BURN = 1.15; // probe dies inside star radius * this
export const HOLE_CAPTURE = 1.0; // probe dies inside black hole radius * this
export const ASSIST_RING = 2.1; // slingshot counts inside body radius * this
export const ASSIST_MIN_SPEED_GAIN = 25; // px/s gained to count a slingshot
export const ASTEROID_BOUNCE = 0.82; // velocity kept after an asteroid bounce

// Scoring
export const CORE_SCORE = 100;
export const COMBO_BONUS = 50; // per slingshot level, times combo
export const PROBE_BONUS = 150; // per unused probe when a system is charted
export const PAR_BONUS = 200; // beating a system's par time
export const CREDIT_PER_CORE = 120;

// Palette — deep indigo space, warm suns, cyan UI. No external assets.
export const PALETTE = {
  bgTop: '#070b1e',
  bgMid: '#0d1330',
  bgBot: '#141a3d',
  panel: 'rgba(8, 12, 32, 0.82)',
  panelEdge: 'rgba(120, 160, 255, 0.35)',
  text: '#dfe7ff',
  dim: '#8fa0cc',
  accent: '#6ee7ff',
  gold: '#ffd166',
  danger: '#ff5d73',
  good: '#7dffb0',
  trajectory: 'rgba(110, 231, 255, 0.85)',
  trajectoryHot: 'rgba(255, 209, 102, 0.9)',
};

export const RANKS = [
  { min: 0, title: 'ROOKIE SCOUT' },
  { min: 1200, title: 'STAR CHARTIST' },
  { min: 2600, title: 'VOID NAVIGATOR' },
  { min: 4200, title: 'MASTER CARTOGRAPHER' },
];
