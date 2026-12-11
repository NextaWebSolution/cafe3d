import { acquireBeanKit, releaseBeanKit } from '../gl/beans.js';

/** S2 The bean journey: instanced beans drift in from depth, roast, then fall away. */
export async function create(ctx) {
  const stage = await ctx.stage();
  const kit = acquireBeanKit(stage);

  return {
    compose(v) {
      const { s2 } = v.states;
      if (kit.inst.parent !== stage.worlds.A) stage.worlds.A.add(kit.inst);
      kit.inst.visible = s2.drift > 0;
      if (kit.inst.visible) kit.layoutJourney(s2.drift, s2.fall, v.time);
    },
    dispose() {
      if (kit.inst.parent === stage.worlds.A) kit.inst.removeFromParent();
      releaseBeanKit();
    },
  };
}
