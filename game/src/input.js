// SLINGSHOT SURVEY — input.js
// Mouse drag-to-aim (slingshot) and keyboard. Dragging starts anywhere near the
// mothership; the launch vector points AWAY from the drag (pull back, release).
// Arrow keys fine-aim, Space launches, click mid-flight spends the one nudge.

import { DRAG_MAX, LAUNCH_MIN, LAUNCH_MAX } from './config.js';

export function createInput(canvas, hooks) {
  const state = {
    aiming: false,
    aimFrom: null, // {x,y} mothership
    aimTo: null, // current pointer
    pointer: { x: 0, y: 0 },
    keys: {},
  };

  function pos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  }

  canvas.addEventListener('mousedown', (e) => {
    const p = pos(e);
    state.pointer = p;
    if (hooks.canAim() && nearShip(p)) {
      state.aiming = true;
      state.aimFrom = hooks.shipPos();
      state.aimTo = p;
    } else if (hooks.canNudge()) {
      hooks.nudge(p);
    }
  });
  canvas.addEventListener('mousemove', (e) => {
    state.pointer = pos(e);
    if (state.aiming) state.aimTo = state.pointer;
  });
  window.addEventListener('mouseup', () => {
    if (state.aiming) {
      state.aiming = false;
      const v = launchVector(state.aimFrom, state.aimTo);
      if (v.power > 0.12) hooks.launch(v.vx, v.vy, v.power);
      state.aimTo = null;
    }
  });
  canvas.addEventListener('mouseleave', () => { state.aiming = false; state.aimTo = null; });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    state.keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') { e.preventDefault(); hooks.onSpace(); }
    if (e.key.toLowerCase() === 'r') hooks.onRestart();
    if (e.key.toLowerCase() === 'n') hooks.onNext();
    if (e.key.toLowerCase() === 'p') hooks.onPause();
    if (e.key.toLowerCase() === 'm') hooks.onMute();
    if (e.key === 'Enter') hooks.onConfirm();
    if (e.key === 'Escape') hooks.onEscape();
  });
  window.addEventListener('keyup', (e) => { state.keys[e.key.toLowerCase()] = false; });

  function nearShip(p) {
    const s = hooks.shipPos();
    return Math.hypot(p.x - s.x, p.y - s.y) < 90;
  }

  return state;
}

// Pull-back vector: launch direction is opposite the drag, power by drag length.
export function launchVector(from, to) {
  if (!from || !to) return { vx: 0, vy: 0, power: 0 };
  const dx = from.x - to.x, dy = from.y - to.y;
  const len = Math.hypot(dx, dy);
  const power = Math.min(1, len / DRAG_MAX);
  const speed = LAUNCH_MIN + power * (LAUNCH_MAX - LAUNCH_MIN);
  const ux = len > 1 ? dx / len : 1, uy = len > 1 ? dy / len : 0;
  return { vx: ux * speed, vy: uy * speed, power };
}
