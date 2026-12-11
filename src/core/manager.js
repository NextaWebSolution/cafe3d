import { SCENES } from './ids.js';

/** Code-split by scene. Vite turns each import() into its own chunk. */
const loaders = {
  s1: () => import('../scenes/s1.js'),
  s2: () => import('../scenes/s2.js'),
  s3: () => import('../scenes/s3.js'),
  s4: () => import('../scenes/s4.js'),
  s5: () => import('../scenes/s5.js'),
  s6: () => import('../scenes/s6.js'),
  s7: () => import('../scenes/s7.js'),
  s8: () => import('../scenes/s8.js'),
  s9: () => import('../scenes/s9.js'),
};

/**
 * Loads a scene's module and assets when the previous scene passes 50%, and
 * disposes a scene once it is two scenes away from the one on screen.
 */
export class SceneManager {
  constructor(ctx) {
    this.ctx = ctx;
    this.inst = {};
    this.pending = {};
    this.failedAt = {};
    this.want = new Set();
    this.disposed = false;
  }

  update(current, progress) {
    const want = new Set();
    for (const i of [current - 1, current, progress > 0.5 ? current + 1 : -1]) {
      if (i >= 0 && i < SCENES.length) want.add(i);
    }
    this.want = want;
    for (const i of want) this.ensure(i);
    for (const key of Object.keys(this.inst)) if (!want.has(Number(key))) this.release(Number(key));
  }

  ensure(i) {
    if (this.inst[i] || this.pending[i] || this.disposed) return;
    if (this.failedAt[i] && performance.now() - this.failedAt[i] < 5000) return;
    this.pending[i] = loaders[SCENES[i]]()
      .then((mod) => mod.create(this.ctx))
      .then((instance) => {
        delete this.pending[i];
        if (this.disposed || !this.want.has(i)) {
          instance.dispose();
          return;
        }
        this.inst[i] = instance;
        this.ctx.invalidate();
      })
      .catch((err) => {
        delete this.pending[i];
        this.failedAt[i] = performance.now();
        if (!this.disposed) console.warn(`Scene ${SCENES[i]} could not load.`, err);
      });
  }

  release(i) {
    const instance = this.inst[i];
    if (!instance) return;
    delete this.inst[i];
    instance.dispose();
  }

  get(id) {
    return this.inst[SCENES.indexOf(id)] || null;
  }

  sequence(id) {
    const instance = this.get(id);
    return instance && instance.sequence ? instance.sequence : null;
  }

  loadedIds() {
    return Object.keys(this.inst).map((k) => SCENES[k]).join(' ');
  }

  dispose() {
    this.disposed = true;
    for (const key of Object.keys(this.inst)) this.release(Number(key));
  }
}
