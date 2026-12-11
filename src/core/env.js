/** Query flags and small shared helpers. */
export const qs = new URLSearchParams(location.search);

export const flags = {
  /** One flag hides every placeholder label: build with VITE_PLACEHOLDER_LABELS=false, or add ?labels=0. */
  labels: import.meta.env.VITE_PLACEHOLDER_LABELS !== 'false' && qs.get('labels') !== '0',
  /** ?gl=force skips the slow-device check. ?gl=off forces the still presentation. */
  glForce: qs.get('gl') === 'force',
  /** ?perf=1 opens the debug overlay with the frame-time logger running. */
  perf: qs.has('perf'),
  /** ?shot=1 hides the DOM for poster capture. */
  shot: qs.has('shot'),
};

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Deterministic random numbers, so precomputed paths are the same on every load. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
