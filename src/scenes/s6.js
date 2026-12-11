import { Box3, Group, Vector3 } from 'three';
import { CUP_RIM, makeCheesecake, makeCroissant, makeCup, makeGlass, makePhotoProduct } from '../gl/cup.js';
import { clamp, lerp, smooth } from '../core/env.js';
import { S6_LEAD, SEQ } from '../core/ids.js';
import menu from '../data/menu.json';

/** Code-built stand-ins, used until a cut-out photo or GLB is supplied for the product. */
const STANDINS = {
  cappuccino: (o) => makeCup({ ...o, top: 'latte', size: 1.6 }),
  espresso: (o) => makeCup({ ...o, top: 'crema', size: 1.1 }),
  'caramel-macchiato': (o) =>
    makeGlass({
      ...o,
      stops: [[0, '#f3e6cf'], [0.42, '#ead5b0'], [0.6, '#96551f'], [0.78, '#c99a62'], [1, '#f1e2c8']],
      height: 1.35,
      radius: 0.4,
      top: 'foam',
      size: 1.25,
    }),
  'cold-coffee': (o) =>
    makeGlass({
      ...o,
      stops: [[0, '#3b2212'], [0.5, '#6d4526'], [0.85, '#a8794d'], [1, '#c9a57d']],
      height: 1.6,
      radius: 0.36,
      top: 'cold',
      size: 1.15,
    }),
  mocha: (o) => makeCup({ ...o, top: 'mocha', size: 1.45 }),
  'butter-croissant': (o) => makeCroissant({ ...o, size: 1.3 }),
  'baked-cheesecake': (o) => makeCheesecake({ ...o, size: 1.3 }),
};

async function loadGlb(url) {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/libs/meshopt_decoder.module.js'),
  ]);
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  const group = new Group();
  group.add(gltf.scene);
  // Normalise: base on the ground, 1.5 units tall.
  const box = new Box3().setFromObject(gltf.scene);
  const size = box.getSize(new Vector3());
  const k = 1.5 / Math.max(size.y, 0.001);
  gltf.scene.scale.setScalar(k);
  gltf.scene.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  return {
    group,
    dispose() {
      group.removeFromParent();
      gltf.scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            for (const key of Object.keys(m)) if (m[key] && m[key].isTexture) m[key].dispose();
            m.dispose();
          }
        }
      });
    },
  };
}

/**
 * S6 The signature collection. One product on screen at a time.
 * The first product is the cup from the S5 match cut: it fades in seen from above,
 * at the size and position of the cup in the last film frame, then the camera tilts down.
 */
export async function create(ctx) {
  const stage = await ctx.stage();
  const world = stage.worlds.B;
  const section = document.getElementById('s6');
  const visual = section.querySelector('.s6__visual');
  const manifest = ctx.manifest;
  const options = { colors: stage.colors, clearcoat: stage.cfg.clearcoat };

  const products = await Promise.all(
    menu.items.map(async (item, index) => {
      const entry = manifest.products && manifest.products[item.id];
      let built = null;
      let kind = 'standin';
      try {
        if (entry && entry.type === 'glb') {
          built = await loadGlb(entry.file);
          kind = 'glb';
        } else if (entry && entry.type === 'image') {
          built = makePhotoProduct({ url: entry.file, aspect: entry.aspect || 1, height: 1.9 });
          kind = 'image';
        }
      } catch (err) {
        console.warn(`Product visual for ${item.id} could not load, using the stand-in.`, err);
      }
      if (!built) {
        const topUrl = index === 0 && manifest.tex && manifest.tex.latteTop ? manifest.tex.latteTop.file : null;
        built = (STANDINS[item.id] || STANDINS.espresso)({ ...options, topUrl });
      }
      const holder = new Group();
      holder.add(built.group);
      holder.visible = false;
      world.add(holder);
      return { id: item.id, holder, built, kind };
    })
  );

  // Phones show the product in a band above the text: smaller, and it changes sideways, so it never crosses the copy.
  const phoneTier = ctx.tier === 'phone';
  const fit = phoneTier ? 0.74 : 1;
  for (const p of products) p.holder.scale.setScalar(fit);
  const firstIsCup = products[0] && products[0].kind === 'standin' && products[0].id === 'cappuccino';
  const cupScale = 1.6 * fit;
  const SPACING = 4.4;
  const count = products.length;

  // Fine pointers tilt the product toward the cursor. Touch never depends on it.
  const pointerTarget = { x: 0, y: 0 };
  const pointer = { x: 0, y: 0 };
  const onMove = (e) => {
    pointerTarget.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointerTarget.y = (e.clientY / window.innerHeight) * 2 - 1;
    ctx.invalidate();
  };
  if (ctx.fine) window.addEventListener('pointermove', onMove, { passive: true });

  function matchCut(v, W, H) {
    const meta = manifest.sequences[SEQ.s5];
    if (!firstIsCup || !meta) return null;
    const set = meta[v.set];
    const cup = set.cup || { x: 0.5, y: 0.5, r: 0.2 };
    const fit = v.film.fit(set.w, set.h, 1 + 0.15 * v.states.s5.zoom);
    const rpx = Math.max(8, cup.r * set.h * fit.scale);
    const dist = (CUP_RIM.radius * cupScale * H) / (2 * Math.tan((stage.camera.fov * Math.PI) / 360) * rpx);
    return {
      cx: (fit.dx + cup.x * set.w * fit.scale) / W,
      cy: (fit.dy + cup.y * set.h * fit.scale) / H,
      dist,
      handle: ((cup.handle || 0) * Math.PI) / 180,
    };
  }

  return {
    compose(v) {
      const { s6 } = v.states;
      const { camera } = stage;
      const { width: W, height: H } = stage.size;
      const x = s6.x;
      const tilt = smooth(0, 1, s6.tilt);
      const phone = v.tier === 'phone';

      // Where the product sits on screen: the centre of the empty visual column.
      const cx = (visual.offsetLeft + visual.offsetWidth / 2) / W;
      const cy = (visual.offsetTop + visual.offsetHeight / 2) / H;
      const frameDist = phone ? 12.6 : v.tier === 'tablet' ? 8.8 : 7.6;
      const rimY = CUP_RIM.height * cupScale;
      const mc = matchCut(v, W, H);

      const polar = lerp(0.0006, 1.32, mc ? tilt : 1);
      const dist = lerp(mc ? mc.dist : frameDist, frameDist, tilt);
      const lookY = lerp(mc ? rimY : 0.75 * fit, 0.75 * fit, tilt);
      camera.up.set(0, 1, 0);
      camera.position.set(0, lookY + dist * Math.cos(polar), dist * Math.sin(polar));
      camera.lookAt(0, lookY, 0);
      stage.setCentre(lerp(mc ? mc.cx : cx, cx, tilt), lerp(mc ? mc.cy : cy, cy, tilt));

      // Pointer smoothing: keeps drawing until it settles.
      pointer.x += (pointerTarget.x - pointer.x) * 0.1;
      pointer.y += (pointerTarget.y - pointer.y) * 0.1;
      if (Math.abs(pointerTarget.x - pointer.x) + Math.abs(pointerTarget.y - pointer.y) > 0.002) v.keepAlive = true;

      // Each product holds centre for most of its share of the scroll, then gives way to the next.
      let xs;
      if (x < 1 + S6_LEAD) {
        xs = smooth(0.7 + S6_LEAD, 1 + S6_LEAD, x);
      } else {
        const k = Math.min(count - 1, Math.floor(x - S6_LEAD));
        xs = k + smooth(0.7, 1.0, x - S6_LEAD - k);
      }
      for (let i = 0; i < count; i++) {
        const { holder } = products[i];
        const off = i - xs;
        holder.visible = Math.abs(off) < 0.995;
        if (!holder.visible) continue;
        const u = i === 0 ? clamp(x / (1 + S6_LEAD)) : clamp(x - S6_LEAD - i);
        const settle = i === 0 ? tilt : 1;
        if (phoneTier) holder.position.set(off * SPACING * 0.9, 0, (u - 0.35) * 0.5 * settle);
        else holder.position.set(0, -off * SPACING, (u - 0.35) * 0.5 * settle);
        holder.rotation.set(
          pointer.y * 0.1 * settle,
          (i === 0 && mc ? mc.handle * (1 - tilt) : 0) + (-0.45 + (u - 0.35) * 0.35 + pointer.x * 0.22) * settle,
          0
        );
      }

      stage.key.intensity = 190;
      stage.rim.intensity = 2.1;
      stage.scene.environmentIntensity = 0.34;
      stage.pointer.position.set(pointer.x * 2.4, 1.5 - pointer.y * 0.6, 3.4);
      stage.pointer.intensity = ctx.fine ? 14 * tilt : 0;
      v.useDof = false;
    },
    dispose() {
      window.removeEventListener('pointermove', onMove);
      for (const p of products) {
        p.built.dispose();
        p.holder.removeFromParent();
      }
    },
  };
}
