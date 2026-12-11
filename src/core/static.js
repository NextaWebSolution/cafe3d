import manifest from '../data/assets.manifest.json';
import { bus } from './bus.js';
import { SCENES, SEQ } from './ids.js';
import { initLoops } from '../ui/loops.js';

let started = false;

function posterFor(id, mobile) {
  if (SEQ[id]) {
    const meta = manifest.sequences[SEQ[id]];
    return meta ? `seq/${SEQ[id]}/still${mobile ? '-m' : ''}.webp?v=${meta.v || '0'}` : null;
  }
  const entry = manifest.posters && manifest.posters[id];
  if (!entry) return null;
  return `${mobile && entry.mobile ? entry.mobile : entry.desktop}?v=${entry.v || '0'}`;
}

/**
 * The still presentation: reduced motion, no WebGL, or a slow device.
 * Every scene is one screen with a still poster and its text. No Lenis, no scrubbed
 * camera, no idle loops, no autoplay video.
 */
export function startStatic() {
  if (started) return;
  started = true;
  bus.mode = 'static';
  const mobile = window.matchMedia('(max-width: 767.98px), (orientation: portrait)').matches;
  SCENES.forEach((id, i) => {
    if (id === 's8') return;
    const frame = document.querySelector(`#${id} .scene__frame`);
    const url = posterFor(id, mobile);
    if (!frame || !url || frame.querySelector('.scene__poster')) return;
    const img = document.createElement('img');
    img.className = 'scene__poster';
    img.alt = '';
    img.decoding = 'async';
    img.loading = i === 0 ? 'eager' : 'lazy';
    img.src = url;
    frame.prepend(img);
  });
  initLoops({ autoplay: false, small: mobile });
}

/** Called by the film layer when it has to give up. Keeps the reader at the scene they were on. */
export function switchToStatic(reason, current = 0) {
  const html = document.documentElement;
  html.classList.remove('is-film');
  html.classList.add('is-static');
  html.dataset.reason = reason;
  if (reason === 'slow' || reason === 'no-webgl') {
    try {
      sessionStorage.setItem('film-mode', 'static');
    } catch {
      /* private mode: the check simply runs again next time */
    }
  }
  startStatic();
  const target = document.getElementById(SCENES[current]);
  if (target && current > 0) target.scrollIntoView();
}
