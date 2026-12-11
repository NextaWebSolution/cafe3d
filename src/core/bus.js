/** Shared runtime state read by the header, the sound cues and the debug overlay. */
export const bus = {
  mode: 'static',
  tier: '',
  lenis: null,
  /** Per-scene timeline progress, 0 to 1, keyed s1..s9. Updated on every composed frame. */
  progress: {},
  /** Index of the scene on screen. */
  current: 0,
  stats: { fps: 0, frameMs: 0, calls: 0, triangles: 0, glMode: '', loaded: '', film: '' },
  listeners: new Set(),
  onFrame(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  },
  emitFrame() {
    for (const fn of this.listeners) fn(this);
  },
};
