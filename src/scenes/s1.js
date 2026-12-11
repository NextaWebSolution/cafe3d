import { Euler, Quaternion, Vector3 } from 'three';
import { acquireBeanKit, makeCone, makeDust, releaseBeanKit } from '../gl/beans.js';
import { lerp, smooth } from '../core/env.js';

/**
 * S1 The dark opening, and the camera for the whole bean world (S1 and S2).
 * S1 dollies in and pulls focus. S2 adds its orbit on top of where S1 ended,
 * so the move from one scene into the next has no cut.
 */
export async function create(ctx) {
  const stage = await ctx.stage();
  const world = stage.worlds.A;
  const kit = acquireBeanKit(stage);
  world.add(kit.hero);
  const dust = makeDust(stage.cfg.dust, stage.colors.gold);
  stage.air.A.add(dust.points);
  const cone = makeCone(stage.key.position, stage.colors.gold);
  stage.air.A.add(cone.mesh);
  const target = new Vector3();
  // Creased face toward the camera, long axis on a diagonal, then the scroll-driven spin on top.
  const qBase = new Quaternion().setFromEuler(new Euler(-Math.PI / 2 + 0.3, 0, 0));
  const qTilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.55);
  const qSpin = new Quaternion();
  const up = new Vector3(0, 1, 0);

  return {
    compose(v) {
      const { s1, s2 } = v.states;
      const { camera } = stage;
      const phone = v.tier === 'phone';

      // Camera on a sphere around the hero bean.
      // A portrait phone sees a narrow slice, so the camera stands further back.
      const radius = (lerp(26, 6.2, s1.dolly) - 2.5 * s2.closer) * (phone ? 1.9 : 1);
      const azimuth = 0.32 + s2.orbit * ((Math.PI * 2) / 3);
      const elevation = lerp(0.06, 0.2, s1.dolly) + 0.12 * s2.orbit;
      camera.up.set(0, 1, 0);
      camera.position.set(
        radius * Math.sin(azimuth) * Math.cos(elevation),
        radius * Math.sin(elevation),
        radius * Math.cos(azimuth) * Math.cos(elevation)
      );
      camera.lookAt(target);
      stage.setCentre(phone ? 0.5 : 0.66, phone ? 0.38 : 0.46);

      // The hero bean: 1.5 turns across S2, then it falls away with the rest.
      qSpin.setFromAxisAngle(up, 0.32 + s2.spin * Math.PI * 3);
      kit.hero.quaternion.copy(qSpin).multiply(qTilt).multiply(qBase);
      kit.hero.position.set(0, -s2.fall * s2.fall * 9, 0);
      kit.setRoast(s2.roast);

      // Light: the gold cone fades up, the key comes up with it.
      const lit = smooth(0, 1, s1.cone);
      stage.key.intensity = 330 * (0.16 + 0.84 * lit);
      stage.rim.intensity = 1.7 * (0.3 + 0.7 * lit);
      stage.pointer.intensity = 0;
      stage.scene.environmentIntensity = 0.12 + 0.3 * lit;
      cone.uniforms.uOpacity.value = lit * (1 - smooth(0.2, 0.9, s2.orbit) * 0.55);
      dust.uniforms.uTime.value = v.time;
      dust.uniforms.uOpacity.value = 0.55 * lit;
      dust.uniforms.uSize.value = 46 * stage.renderer.getPixelRatio();

      // Focus pull: starts well in front of the bean, lands on it.
      const pull = smooth(0, 1, s1.focus);
      stage.setFocus(lerp(radius * 0.55, radius, pull), lerp(2.4, 2.0, pull), lerp(1.7, 1.25, pull));
      v.useDof = true;
    },
    dispose() {
      kit.hero.removeFromParent();
      dust.dispose();
      cone.dispose();
      releaseBeanKit();
    },
  };
}
