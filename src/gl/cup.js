import {
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  TorusGeometry,
  Vector2,
} from 'three';
import { makeBumpNormal, makeContactShadow, makeLayered, makeLiquidTop } from './textures.js';

/**
 * Stand-in tableware and food, built in code. Each factory returns a Group whose
 * origin is the centre of its base, plus a dispose() that frees what it created.
 */
const v2 = (x, y) => new Vector2(x, y);

/** Rim radius and rim height of the unit cup, used by the S5 to S6 match cut. */
export const CUP_RIM = { radius: 0.52, height: 0.03 + 0.62 };

function tracker() {
  const items = [];
  return {
    add(item) {
      items.push(item);
      return item;
    },
    dispose() {
      for (const item of items) item.dispose && item.dispose();
    },
  };
}

function ceramic(colors, clearcoat) {
  return clearcoat
    ? new MeshPhysicalMaterial({ color: colors.cream, roughness: 0.24, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18 })
    : new MeshStandardMaterial({ color: colors.cream, roughness: 0.2, metalness: 0 });
}

function shadowPlane(t, radius) {
  const texture = t.add(makeContactShadow(256));
  const mesh = new Mesh(
    t.add(new PlaneGeometry(radius * 2, radius * 2)),
    t.add(new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.9, toneMapped: false }))
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002;
  mesh.renderOrder = -1;
  return mesh;
}

function saucerMesh(t, material, scale = 1) {
  const profile = [
    v2(0, 0), v2(0.3, 0), v2(0.36, 0.012), v2(0.62, 0.05), v2(0.78, 0.085), v2(0.8, 0.1),
    v2(0.785, 0.108), v2(0.6, 0.072), v2(0.36, 0.036), v2(0.3, 0.03), v2(0, 0.03),
  ].map((p) => p.multiplyScalar(scale));
  return new Mesh(t.add(new LatheGeometry(profile, 72)), material);
}

/**
 * Cup, saucer and liquid surface.
 * @param {object} o
 * @param {'latte'|'crema'|'mocha'|'foam'} o.top  stand-in liquid texture
 * @param {string} [o.topUrl]  real cup-top texture cropped from the latte-art clip
 */
export function makeCup({ colors, clearcoat = true, top = 'latte', topUrl = null, size = 1, shadow = true }) {
  const t = tracker();
  const group = new Group();
  const material = t.add(ceramic(colors, clearcoat));

  const saucer = saucerMesh(t, material, 1);
  saucer.name = 'saucer';
  group.add(saucer);

  const outer = [
    v2(0, 0.02), v2(0.26, 0), v2(0.3, 0.02), v2(0.33, 0.1), v2(0.4, 0.25), v2(0.47, 0.42), v2(0.51, 0.56), v2(0.52, 0.62),
    v2(0.512, 0.634), v2(0.498, 0.628), v2(0.486, 0.56), v2(0.446, 0.42), v2(0.38, 0.26), v2(0.3, 0.12), v2(0.2, 0.07), v2(0, 0.06),
  ];
  const cup = new Mesh(t.add(new LatheGeometry(outer, 80)), material);
  cup.name = 'cup';
  cup.position.y = 0.03;
  group.add(cup);

  const handle = new Mesh(t.add(new TorusGeometry(0.17, 0.034, 14, 32, Math.PI * 1.3)), material);
  handle.rotation.z = -(Math.PI * 1.3) / 2;
  handle.position.set(0.47, 0.03 + 0.34, 0);
  group.add(handle);

  const topTexture = t.add(topUrl ? new TextureLoader().load(topUrl) : makeLiquidTop(top));
  topTexture.colorSpace = SRGBColorSpace;
  const liquid = new Mesh(
    t.add(new CircleGeometry(0.487, 64)),
    t.add(new MeshStandardMaterial({ map: topTexture, roughness: 0.66, metalness: 0, envMapIntensity: 0.5 }))
  );
  liquid.name = 'liquid';
  liquid.rotation.x = -Math.PI / 2; // texture up points to world -Z, the top of the screen in a top-down view
  liquid.position.y = 0.03 + 0.575;
  group.add(liquid);

  if (shadow) group.add(shadowPlane(t, 1.25));
  group.scale.setScalar(size);
  return { group, dispose: () => { group.removeFromParent(); t.dispose(); } };
}

/** Tall glass with a layered drink. Stops are [position, colour] from bottom to top. */
export function makeGlass({ colors, stops, height = 1.25, radius = 0.36, top = 'foam', size = 1 }) {
  const t = tracker();
  const group = new Group();
  const wall = 0.022;
  const glassProfile = [
    v2(0, 0), v2(radius * 0.78, 0), v2(radius * 0.8, 0.03), v2(radius, height), v2(radius - wall, height),
    v2(radius * 0.8 - wall, 0.07), v2(0, 0.07),
  ];
  const glass = new Mesh(
    t.add(new LatheGeometry(glassProfile, 64)),
    t.add(new MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2,
      depthWrite: false, side: DoubleSide, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.05,
    }))
  );
  glass.renderOrder = 2;
  group.add(glass);

  const fill = height * 0.86;
  const rTop = radius * 0.8 - wall + (radius * 0.2) * (fill / height) - 0.004;
  const rBottom = radius * 0.8 - wall - 0.004;
  const layers = t.add(makeLayered(stops));
  const drink = new Mesh(
    t.add(new CylinderGeometry(rTop, rBottom, fill - 0.075, 48, 1, true)),
    t.add(new MeshStandardMaterial({ map: layers, roughness: 0.3, metalness: 0 }))
  );
  drink.position.y = 0.075 + (fill - 0.075) / 2;
  group.add(drink);

  const surface = new Mesh(
    t.add(new CircleGeometry(rTop, 48)),
    t.add(new MeshStandardMaterial({ map: t.add(makeLiquidTop(top, 256)), roughness: 0.5 }))
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.y = fill;
  group.add(surface);

  group.add(shadowPlane(t, radius * 2.6));
  group.scale.setScalar(size);
  return { group, dispose: () => { group.removeFromParent(); t.dispose(); } };
}

function plate(t, colors, clearcoat) {
  return saucerMesh(t, t.add(ceramic(colors, clearcoat)), 1.25);
}

/** Croissant stand-in: tapered lobes along a crescent, on a plate. */
export function makeCroissant({ colors, clearcoat = true, size = 1 }) {
  const t = tracker();
  const group = new Group();
  group.add(plate(t, colors, clearcoat));
  const bump = t.add(makeBumpNormal(128, 3.2, 23));
  bump.repeat.set(3, 2);
  const crust = t.add(new MeshStandardMaterial({ color: new Color('#b9722e'), roughness: 0.62, normalMap: bump, normalScale: v2(0.9, 0.9) }));
  const lobe = t.add(new SphereGeometry(1, 28, 20));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5; // -0.5..0.5 along the crescent
    const angle = u * 2.25;
    const bend = 0.52;
    const girth = 0.085 + 0.2 * Math.cos(u * Math.PI) ** 1.2;
    const mesh = new Mesh(lobe, crust);
    mesh.position.set(Math.sin(angle) * bend, 0.11 + girth * 0.82, Math.cos(angle) * bend - bend * 0.72);
    mesh.scale.set(girth * 0.72, girth, girth * 1.12);
    mesh.rotation.y = angle + Math.PI / 2;
    mesh.rotation.z = (i % 2 ? 1 : -1) * 0.05;
    group.add(mesh);
  }
  group.add(shadowPlane(t, 1.5));
  group.scale.setScalar(size);
  return { group, dispose: () => { group.removeFromParent(); t.dispose(); } };
}

/** Baked cheesecake stand-in: a wedge with a biscuit base and a browned top, on a plate. */
export function makeCheesecake({ colors, clearcoat = true, size = 1 }) {
  const t = tracker();
  const group = new Group();
  group.add(plate(t, colors, clearcoat));
  const wedge = (radius, depth, bevel) => {
    const shape = new Shape();
    const half = 0.36;
    shape.moveTo(0, 0);
    shape.lineTo(Math.cos(-half) * radius, Math.sin(-half) * radius);
    shape.absarc(0, 0, radius, -half, half, false);
    shape.lineTo(0, 0);
    const g = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 24 });
    g.rotateX(-Math.PI / 2);
    return t.add(g);
  };
  const bump = t.add(makeBumpNormal(128, 1.6, 31));
  bump.repeat.set(2, 2);
  const base = new Mesh(wedge(0.8, 0.07, 0.012), t.add(new MeshStandardMaterial({ color: new Color('#8a5a2c'), roughness: 0.85, normalMap: bump })));
  const body = new Mesh(wedge(0.79, 0.36, 0.02), t.add(new MeshStandardMaterial({ color: new Color('#f0dfb4'), roughness: 0.55 })));
  const topCrust = new Mesh(wedge(0.792, 0.02, 0.012), t.add(new MeshStandardMaterial({ color: new Color('#c98a3c'), roughness: 0.5, normalMap: bump, normalScale: v2(0.4, 0.4) })));
  base.position.set(-0.4, 0.06, 0);
  body.position.set(-0.4, 0.14, 0);
  topCrust.position.set(-0.4, 0.505, 0);
  const slice = new Group();
  slice.add(base, body, topCrust);
  slice.rotation.y = 0.5;
  group.add(slice);
  group.add(shadowPlane(t, 1.5));
  group.scale.setScalar(size);
  return { group, dispose: () => { group.removeFromParent(); t.dispose(); } };
}

/** A cut-out photo on a plane, for products supplied as transparent images. */
export function makePhotoProduct({ url, aspect = 1, height = 1.5 }) {
  const t = tracker();
  const group = new Group();
  const texture = t.add(new TextureLoader().load(url));
  texture.colorSpace = SRGBColorSpace;
  const mesh = new Mesh(
    t.add(new PlaneGeometry(height * aspect, height)),
    t.add(new MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.02, toneMapped: false }))
  );
  mesh.position.y = height / 2;
  group.add(mesh);
  group.add(shadowPlane(t, height * aspect * 0.7));
  return { group, dispose: () => { group.removeFromParent(); t.dispose(); }, billboard: mesh };
}
