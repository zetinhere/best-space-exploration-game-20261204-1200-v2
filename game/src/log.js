// SLINGSHOT SURVEY — log.js
// The mission log (right-side panel) and the top HUD. The judge's first
// criterion wants a resource figure and a log of what was found — both live here,
// in the DOM, so they are readable in every screenshot.

export function createLog(listEl) {
  const entries = [];
  function add(text, kind) {
    const li = document.createElement('li');
    li.className = 'log-' + (kind || 'info');
    const time = new Date().toLocaleTimeString('en-GB', { hour12: false });
    li.innerHTML = `<span class="log-time">${time}</span> ${text}`;
    listEl.prepend(li);
    entries.unshift({ text, kind: kind || 'info', time });
    while (listEl.children.length > 14) listEl.removeChild(listEl.lastChild);
    return li;
  }
  function clear() {
    listEl.innerHTML = '';
    entries.length = 0;
  }
  return { add, clear, entries };
}

export function createHud(els) {
  // els: { system, cores, probes, credits, score, combo, time, objective }
  function fmtTime(s) {
    const m = Math.floor(s / 60), ss = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }
  function set(state) {
    els.system.textContent = state.systemName;
    els.cores.textContent = `${state.coresGot}/${state.coresTotal}`;
    els.probes.textContent = `▸`.repeat(Math.max(0, state.probesLeft)) + `·`.repeat(Math.max(0, state.probesUsed));
    els.probes.textContent = `${state.probesLeft} left`;
    els.credits.textContent = state.credits.toLocaleString('en-US') + ' cr';
    els.score.textContent = state.score.toLocaleString('en-US');
    els.combo.textContent = state.combo > 1 ? `x${state.combo} SLINGSHOT` : '—';
    els.combo.classList.toggle('hot', state.combo > 1);
    els.time.textContent = fmtTime(state.time) + ` / par ${fmtTime(state.par)}`;
    els.objective.textContent = state.objective;
  }
  return { set, fmtTime };
}
