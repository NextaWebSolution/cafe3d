import { Vector3 } from 'three';
import { acquireBeanKit, releaseBeanKit } from '../gl/beans.js';
import { makeCup } from '../gl/cup.js';

/** S9 Final brand reveal: the cup floats, the camera orbits 90 degrees, beans drift behind. */
export async function create(ctx) {
  const stage = await ctx.stage();
  const world = stage.worlds.C;
  const kit = acquireBeanKit(stage);
  const topUrl = ctx.manifest.tex && ctx.manifest.tex.latteTop ? ctx.manifest.tex.latteTop.file : null;
  const cup = makeCup({ colors: stage.colors, clearcoat: stage.cfg.clearcoat, top: 'latte', topUrl, size: 1.55, shadow: false });
  world.add(cup.group);
  const target = new Vector3(0, 0.45, 0);

  return {
    compose(v) {
      const { s9 } = v.states;
      const { camera } = stage;
      const phone = v.tier === 'phone';
      if (kit.inst.parent !== world) world.add(kit.inst);
      kit.inst.visible = true;
      kit.setRoast(1);
      kit.layoutFinale(v.time);

      // Idle: a slow float and spin, only while S9 is on screen.
      cup.group.position.y = -0.35 + Math.sin(v.time * 0.7) * 0.05;
      cup.group.rotation.y = 0.6 + v.time * 0.12;
      cup.group.rotation.z = Math.sin(v.time * 0.5) * 0.03;

      const radius = phone ? 14 : 7.4;
      const azimuth = -0.35 + s9.orbit * (Math.PI / 2);
      const elevation = 0.3 - s9.orbit * 0.08;
      camera.up.set(0, 1, 0);
      camera.position.set(
        radius * Math.sin(azimuth) * Math.cos(elevation),
        target.y + radius * Math.sin(elevation),
        radius * Math.cos(azimuth) * Math.cos(elevation)
      );
      camera.lookAt(target);
      stage.setCentre(phone ? 0.5 : 0.71, phone ? 0.3 : 0.47);

      stage.key.intensity = 200;
      stage.rim.intensity = 2.3;
      stage.pointer.intensity = 0;
      stage.scene.environmentIntensity = 0.34;
      stage.setFocus(radius, 2.2, 1.5);
      v.useDof = true;
    },
    dispose() {
      if (kit.inst.parent === world) kit.inst.removeFromParent();
      cup.dispose();
      releaseBeanKit();
    },
  };
}
