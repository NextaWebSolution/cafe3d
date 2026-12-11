import { initLoops } from '../ui/loops.js';

/** S8 The human experience: normal page flow. Only the loops need setting up. */
export async function create(ctx) {
  const stop = initLoops({ autoplay: true, small: ctx.tier === 'phone' });
  return { dispose: stop };
}
