/**
 * Stand-in studio. Not part of the site build.
 *
 * Renders the animated stand-ins for the roast, espresso and latte-art sequences from the
 * project's own code-built bean and cup, so every placeholder is on topic and nothing
 * third-party ships. scripts/studio/capture.mjs drives it and writes the clips to
 * assets-source/stills/<name>-standin.mp4. Real footage replaces them.
 *
 * Open through the dev server: /scripts/studio/index.html?scene=s3|s4|s5
 */
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { makeBeanGeometry } from '../../src/gl/beans.js';
import { makeCheesecake, makeCup } from '../../src/gl/cup.js';
import { drawRosetta, makeBumpNormal, makeLiquidTop } from '../../src/gl/textures.js';

const params = new URLSearchParams(location.search);
const which = params.get('scene') || 's5';
const W = 1600;
const H = 900;
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const lerp = (a, b, t) => a + (b - a) * t;

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#060504');
const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 100);
const colors = { cream: new THREE.Color('#f3e9dc'), gold: new THREE.Color('#d8b98a') };

const key = new THREE.SpotLight(0xffd2a0, 300, 0, 0.5, 0.9, 2);
const rim = new THREE.DirectionalLight(0x9db9ff, 2.2);
scene.add(key, key.target, rim);

let update = () => {};

function buildLatte() {
  const cup = makeCup({ colors, clearcoat: true, top: 'latte', shadow: false, size: 1 });
  scene.add(cup.group);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const liquid = cup.group.getObjectByName('liquid');
  liquid.material.map = texture;
  // The stream of milk where it meets the surface.
  const stream = new THREE.Mesh(new THREE.CircleGeometry(0.045, 32), new THREE.MeshBasicMaterial({ color: '#fbf3e6' }));
  stream.rotation.x = -Math.PI / 2;
  cup.group.add(stream);
  // Top-down. The rim is 40% of the frame height, cup centre on frame centre.
  const rimY = 0.65;
  const distance = 0.52 / 0.2 / (2 * Math.tan((15 * Math.PI) / 180));
  camera.position.set(0, rimY + distance, 0.0005);
  camera.lookAt(0, rimY, 0);
  key.position.set(-4.2, 7.5, -3.4);
  key.target.position.set(0, 0.6, 0);
  key.angle = 0.2;
  key.intensity = 520;
  rim.position.set(3, 2.5, 5);
  rim.intensity = 1.2;
  scene.environmentIntensity = 0.35;
  update = (t) => {
    const pour = smooth(0.08, 0.86, t);
    drawRosetta(g, 768, pour);
    texture.needsUpdate = true;
    const on = smooth(0.06, 0.1, t) * (1 - smooth(0.84, 0.88, t));
    stream.visible = on > 0.01;
    stream.scale.setScalar(on);
    stream.position.set(Math.sin(t * 60) * 0.05 * (1 - pour), 0.612, lerp(-0.12, 0.3, pour));
  };
}

function buildEspresso() {
  const cup = makeCup({ colors, clearcoat: true, top: 'crema', shadow: false, size: 1 });
  scene.add(cup.group);
  const liquid = cup.group.getObjectByName('liquid');
  // Inner wall of the cup: radius at a given height, to keep the rising surface inside it.
  const wall = [[0.07, 0.2], [0.12, 0.3], [0.26, 0.38], [0.42, 0.446], [0.56, 0.486]];
  const radiusAt = (y) => {
    for (let i = 1; i < wall.length; i++) {
      if (y <= wall[i][0]) return lerp(wall[i - 1][1], wall[i][1], (y - wall[i - 1][0]) / (wall[i][0] - wall[i - 1][0]));
    }
    return wall[wall.length - 1][1];
  };
  const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1c1a19', metalness: 0.9, roughness: 0.35 });
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.8, 64), steel);
  head.position.y = 1.99;
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 0.28, 64), steel);
  basket.position.y = 1.44;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.07, 64), dark);
  collar.position.y = 1.59;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 1.5, 24), new THREE.MeshStandardMaterial({ color: '#0c0b0a', roughness: 0.4 }));
  handle.rotation.z = Math.PI / 2;
  handle.rotation.y = -0.5;
  handle.position.set(1.15, 1.44, 0.6);
  scene.add(head, basket, collar, handle);
  const streams = [];
  const streamMaterial = new THREE.MeshStandardMaterial({ color: '#3a1c0a', roughness: 0.25, emissive: '#b5651d', emissiveIntensity: 0.5 });
  for (const x of [-0.11, 0.11]) {
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.1, 20), steel);
    spout.position.set(x, 1.26, 0);
    scene.add(spout);
    const s = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.82, 1, 16), streamMaterial);
    scene.add(s);
    streams.push({ mesh: s, x });
  }
  const blond = new THREE.Color('#c98b3f');
  const deep = new THREE.Color('#2e1508');
  // Cup centre on the frame centre. Cup 14% and saucer 22% of the frame width,
  // so both stay inside the slice of the frame a tall phone shows.
  const centreY = 0.36;
  const distance = 7.6;
  const elevation = 0.16;
  camera.position.set(0, centreY + Math.sin(elevation) * distance, Math.cos(elevation) * distance);
  camera.lookAt(0, centreY, 0);
  key.position.set(-4.5, 5.5, 4.5);
  key.target.position.set(0, 0.9, 0);
  key.angle = 0.26;
  key.intensity = 420;
  rim.position.set(1.6, 0.9, -6);
  rim.intensity = 2.4;
  rim.color.set('#ffd9a8');
  scene.environmentIntensity = 0.5;
  update = (t) => {
    const flow = smooth(0.15, 0.22, t) * (1 - smooth(0.76, 0.8, t));
    const level = smooth(0.17, 0.8, t);
    const y = lerp(0.085, 0.575, level);
    liquid.position.y = 0.03 + y;
    liquid.scale.setScalar(radiusAt(y) / 0.487);
    liquid.visible = level > 0.001;
    streamMaterial.color.copy(deep).lerp(blond, smooth(0.25, 0.8, t));
    streamMaterial.emissiveIntensity = 0.35 + 0.5 * smooth(0.25, 0.8, t);
    const top = 1.21;
    const bottom = 0.03 + y;
    const width = 0.012 + 0.02 * smooth(0.18, 0.45, t) * (1 - 0.4 * smooth(0.6, 0.8, t));
    for (const s of streams) {
      s.mesh.visible = flow > 0.01;
      s.mesh.scale.set(width * flow, top - bottom, width * flow);
      s.mesh.position.set(s.x * (1 - 0.25 * flow), (top + bottom) / 2, 0);
    }
  };
}

function buildRoast() {
  const R = 1.6;
  const steel = new THREE.MeshStandardMaterial({ color: '#8d8a86', metalness: 1, roughness: 0.38 });
  const iron = new THREE.MeshStandardMaterial({ color: '#191513', metalness: 0.85, roughness: 0.55 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2.6, 96, 1, true), new THREE.MeshStandardMaterial({ color: '#3a2a20', metalness: 0.7, roughness: 0.5, side: THREE.BackSide }));
  drum.rotation.x = Math.PI / 2;
  drum.position.z = -1.3;
  const back = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ color: '#241812', metalness: 0.6, roughness: 0.6 }));
  back.position.z = -2.6;
  const face = new THREE.Mesh(new THREE.RingGeometry(R + 0.02, 9, 96), iron);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.1, 20, 128), steel);
  scene.add(drum, back, face, ring);
  // Vanes inside the drum, so its rotation reads.
  const vanes = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 2.3), iron);
    const a = (i / 4) * Math.PI * 2;
    vane.position.set(Math.cos(a) * (R - 0.17), Math.sin(a) * (R - 0.17), -1.3);
    vane.rotation.z = a + Math.PI / 2;
    vanes.add(vane);
  }
  scene.add(vanes);
  const count = 460;
  const normalMap = makeBumpNormal(128, 2.2, 11);
  normalMap.repeat.set(4, 2);
  const beans = new THREE.InstancedMesh(makeBeanGeometry(20, 14), new THREE.MeshStandardMaterial({ color: '#4d2b14', roughness: 0.55, normalMap }), count);
  scene.add(beans);
  let seed = 99;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const data = [];
  for (let i = 0; i < count; i++) {
    data.push({
      layer: rand() * rand() * 0.75,
      phase: rand() * Math.PI * 2,
      spread: (rand() - 0.5) * 1.1,
      z: -2.4 + rand() * 2.3,
      speed: 0.75 + rand() * 0.5,
      arc: 0.5 + rand() * 0.7,
      axis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
      spin: rand() * Math.PI * 2,
      scale: 0.1 + rand() * 0.035,
    });
  }
  const glow = new THREE.PointLight(0xff9a45, 16, 12, 2);
  glow.position.set(0.3, 0.5, -0.9);
  scene.add(glow);
  key.position.set(-5, 6, 6);
  key.intensity = 260;
  rim.position.set(4, 3, 3);
  rim.intensity = 1.4;
  scene.environmentIntensity = 0.3;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  update = (t) => {
    const turn = t * 4.6;
    vanes.rotation.z = -turn;
    const TWO_PI = Math.PI * 2;
    const carry = Math.PI * 1.15; // share of the cycle spent riding up the wall
    for (let i = 0; i < count; i++) {
      const b = data[i];
      const a = (((b.phase + turn * b.speed) % TWO_PI) + TWO_PI) % TWO_PI;
      const rr = R - 0.14 - b.layer;
      const from = -Math.PI / 2 + b.spread * 0.5; // resting place at the bottom of the drum
      const to = from - Math.PI * 0.62; // carried up the left side
      if (a < carry) {
        const angle = lerp(from, to, a / carry);
        p.set(Math.cos(angle) * rr, Math.sin(angle) * rr, b.z);
      } else {
        // let go of the wall and fall back across the drum
        const u = (a - carry) / (TWO_PI - carry);
        const x0 = Math.cos(to) * rr, y0 = Math.sin(to) * rr;
        const x1 = Math.cos(from) * rr, y1 = Math.sin(from) * rr;
        p.set(lerp(x0, x1, u), lerp(y0, y1, u * u) + b.arc * 0.5 * u * (1 - u), b.z);
      }
      q.setFromAxisAngle(b.axis, b.spin + turn * 2.4 * b.speed);
      s.setScalar(b.scale);
      m.compose(p, q, s);
      beans.setMatrixAt(i, m);
    }
    beans.instanceMatrix.needsUpdate = true;
    glow.intensity = 16 + 3 * Math.sin(t * 40);
    // slow push toward the drum
    camera.position.set(lerp(-0.35, 0, t), lerp(0.3, 0.1, t), lerp(8.8, 6.1, t));
    camera.lookAt(0, 0, -0.6);
  };
}

function buildCake() {
  const cake = makeCheesecake({ colors, clearcoat: true, size: 1 });
  scene.add(cake.group);
  camera.position.set(1.4, 1.5, 3.3);
  camera.lookAt(0, 0.28, 0);
  key.position.set(-4, 5, 3.5);
  key.target.position.set(0, 0.3, 0);
  key.angle = 0.3;
  key.intensity = 300;
  rim.position.set(2.5, 2.5, -5);
  rim.intensity = 2.2;
  scene.environmentIntensity = 0.45;
}

if (which === 'cake') buildCake();
else if (which === 's3') buildRoast();
else if (which === 's4') buildEspresso();
else buildLatte();

window.renderAt = (t) => {
  update(t);
  renderer.render(scene, camera);
  return true;
};
window.frameData = (t) => {
  window.renderAt(t);
  return renderer.domElement.toDataURL('image/jpeg', 0.93);
};

new HDRLoader().load(
  '/assets-source/hdri/studio.hdr',
  (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(texture).texture;
    window.renderAt(parseFloat(params.get('t') || '1'));
    window.studioReady = true;
  },
  undefined,
  () => {
    window.renderAt(parseFloat(params.get('t') || '1'));
    window.studioReady = true;
  }
);
void makeLiquidTop;
