import { Sequence } from '../film/sequence.js';
import { SEQ } from '../core/ids.js';

/** Shared factory for the four film scenes. Loads the sequence and releases it on dispose. */
export function createFilmScene(sceneId, ctx) {
  const id = SEQ[sceneId];
  const meta = ctx.manifest.sequences[id];
  if (!meta) return { dispose() {} };
  const sequence = new Sequence({
    id,
    meta,
    set: ctx.set,
    windowSize: ctx.tier === 'desktop' ? 8 : 6,
    onFrame: ctx.invalidate,
  });
  ctx.film.poster(id);
  sequence.start(sequence.indexFor(ctx.states[sceneId].frame));
  return {
    sequence,
    dispose() {
      sequence.dispose();
      ctx.film.dropPoster(id);
    },
  };
}
