import { bus } from './bus.js';
import { flags } from './env.js';
import { SCENES } from './ids.js';

/**
 * D key: scene name, progress 0 to 1 and fps, plus draw calls, triangles and heap.
 * With ?perf=1 it also logs frame times while you scroll and prints a summary to copy.
 */
export function initDebug() {
  let panel = null;
  let raf = 0;
  let last = 0;
  let acc = 0;
  let frames = 0;
  let fps = 0;
  let lastSig = '';
  const log = [];
  let logging = flags.perf;
  let peakCalls = 0;
  let peakTriangles = 0;

  const titles = {};
  for (const id of SCENES) titles[id] = (document.getElementById(id) || {}).dataset?.title || id;

  function summary() {
    if (!log.length) return 'no frames logged yet: scroll through the film first';
    const sorted = [...log].sort((a, b) => a - b);
    const avg = log.reduce((a, b) => a + b, 0) / log.length;
    const p95 = sorted[Math.floor(sorted.length * 0.95)];
    const heap = performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB` : 'n/a';
    return [
      `frames ${log.length}`,
      `avg ${avg.toFixed(1)} ms (${(1000 / avg).toFixed(1)} fps)`,
      `p95 ${p95.toFixed(1)} ms`,
      `worst ${sorted[sorted.length - 1].toFixed(1)} ms`,
      `peak draw calls ${peakCalls}`,
      `peak triangles ${peakTriangles}`,
      `heap ${heap}`,
      `tier ${bus.tier}`,
      `${navigator.userAgent}`,
    ].join('\n');
  }

  function render() {
    if (!panel) return;
    const id = SCENES[bus.current] || 's1';
    const p = bus.progress[id] || 0;
    const s = bus.stats;
    peakCalls = Math.max(peakCalls, s.calls || 0);
    peakTriangles = Math.max(peakTriangles, s.triangles || 0);
    const heap = performance.memory ? `${(performance.memory.usedJSHeapSize / 1048576).toFixed(1)} MB` : 'n/a';
    panel.querySelector('pre').textContent =
      `scene     ${id.toUpperCase()} ${titles[id]}\n` +
      `progress  ${p.toFixed(3)}\n` +
      `fps       ${fps.toFixed(0)}   work ${(s.frameMs || 0).toFixed(1)} ms\n` +
      `mode      ${bus.mode} / ${bus.tier} / gl ${s.glMode || '-'} / film ${s.film || '-'}\n` +
      `draw      ${s.calls || 0} calls, ${s.triangles || 0} tris\n` +
      `gpu       ${s.geometries || 0} geometries, ${s.textures || 0} textures\n` +
      `loaded    ${s.loaded || '-'}\n` +
      `heap      ${heap}` +
      (logging ? `\nlogging   ${log.length} frames` : '');
  }

  function toggle(force) {
    const show = force !== undefined ? force : !panel;
    if (show && !panel) {
      panel = document.createElement('div');
      panel.className = 'debug';
      panel.innerHTML = '<pre style="margin:0;font:inherit"></pre><button type="button">Copy perf summary</button>';
      panel.querySelector('button').addEventListener('click', () => {
        const text = summary();
        console.log(`[perf]\n${text}`);
        if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
      });
      document.body.append(panel);
      last = 0;
      const loop = (t) => {
        if (!panel) return;
        if (last) {
          const delta = t - last;
          acc += delta;
          frames++;
          if (acc >= 500) {
            fps = (1000 * frames) / acc;
            acc = 0;
            frames = 0;
          }
          // Log only frames where the film actually moved, so idle time does not flatter the numbers.
          const sig = SCENES.map((id) => (bus.progress[id] || 0).toFixed(4)).join();
          if (logging && sig !== lastSig) log.push(delta);
          lastSig = sig;
        }
        last = t;
        render();
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    } else if (!show && panel) {
      panel.remove();
      panel = null;
      cancelAnimationFrame(raf);
    }
  }

  window.addEventListener('keydown', (event) => {
    if (event.key !== 'd' && event.key !== 'D') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = (event.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    logging = true;
    toggle();
  });
  if (flags.perf) toggle(true);
  // For measurement scripts.
  window.__film = { bus, summary };
}
