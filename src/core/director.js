import { SEQ } from './ids.js';
import { clamp } from './env.js';

/**
 * Turns the nine scene states into one frame. Scroll position alone decides the
 * result: nothing here keeps history, so scrolling back or reloading mid-page
 * lands on the same picture. Only the time value feeds the idle loops.
 */
export function compose(v) {
  const S = v.states;
  const p = v.tls.map((tl) => tl.progress());
  let c = 0;
  for (let i = 0; i < p.length; i++) if (p[i] > 0) c = i;
  v.p = p;
  v.current = c;
  v.useDof = false;
  v.keepAlive = false;

  /* ---- film canvas: which sequence, which frame, what zoom ---- */
  let film = null;
  const z5 = 1 + 0.15 * S.s5.zoom;
  if (c <= 1) film = p[1] > 0.5 ? ['s3', 0, 1] : null;
  else if (c === 2) film = ['s3', S.s3.frame, 1];
  else if (c === 3) film = ['s4', S.s4.frame, 1 + 0.07 * S.s4.push];
  else if (c === 4) film = ['s5', S.s5.frame, z5];
  else if (c === 5) film = S.s6.x < 3 ? ['s5', S.s5.frame, z5] : ['s7', 0, 1];
  else if (c === 6 || c === 7) film = ['s7', S.s7.frame, 1];
  if (film) v.film.request(SEQ[film[0]], v.manager.sequence(film[0]), film[1], film[2]);
  else v.film.request(null);
  v.filmScene = film ? film[0] : '';

  /* ---- which real-time world is on screen ---- */
  let mode = 'overlay';
  if (c <= 1) mode = 'A';
  else if (c === 5) mode = 'B';
  else if (c === 8 || (c === 7 && v.visible[8])) mode = 'C';
  else if (c === 7) mode = 'none';
  v.mode = mode;

  /* ---- screen-space effects. Each transition is the sum of its two halves, so it stays continuous across the seam ---- */
  const smokeA = S.s2.smoke + S.s3.clear; // S2 out, S3 in
  const smokeB = S.s3.smoke + S.s4.clear; // S3 out, S4 in
  const dip = S.s6.black + S.s7.clear; // S6 out, S7 in
  let black = clamp(Math.min(dip, 2 - dip) * 1.2);
  if (mode === 'C') black = Math.max(black, 1 - S.s8.out); // S8 fades to black, S9 comes up out of it
  v.fx = {
    time: v.time,
    smoke: smokeB > 0 ? smokeB : smokeA,
    smokeSeed: smokeB > 0 ? 3.7 : 0,
    steam: c === 3 ? S.s4.steam * (1 - S.s4.wipe) : 0,
    haze: c === 2 ? S.s3.embers * 0.9 : 0,
    embers: c === 2 ? S.s3.embers : 0,
    wipe: S.s4.wipe + S.s5.clear, // S4 out, S5 in
    black,
  };

  /* ---- 3D worlds ---- */
  if (v.stage) {
    if (mode === 'A') {
      const s1 = v.manager.get('s1');
      const s2 = v.manager.get('s2');
      if (s1) s1.compose(v);
      if (s2) s2.compose(v);
      if (!s1) v.fx.black = 1; // camera not ready yet: hold black instead of a wrong frame
    } else if (mode === 'B') {
      const s6 = v.manager.get('s6');
      if (s6) s6.compose(v);
      else v.fx.black = 1;
    } else if (mode === 'C') {
      const s9 = v.manager.get('s9');
      if (s9) s9.compose(v);
      else v.fx.black = 1;
    }
  }

  /* ---- canvas layering ---- */
  v.glOpacity = mode === 'B' ? clamp(S.s6.fade) : 1;
  // The film canvas hides while an opaque 3D world covers it completely.
  v.filmVisible = !((mode === 'A' || mode === 'B' || mode === 'C') && v.glOpacity >= 1) || (mode === 'B' && !v.manager.get('s6'));

  /* ---- idle loops run only while their scene is on screen ---- */
  v.idle =
    (mode === 'A' && (v.visible[0] || v.visible[1])) ||
    (c === 2 && S.s3.embers > 0) ||
    (c === 3 && S.s4.steam > 0) ||
    (mode === 'C' && v.visible[8]);
}
