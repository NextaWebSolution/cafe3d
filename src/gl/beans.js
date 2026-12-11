import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Points,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';
import { clamp, lerp, rng, smooth } from '../core/env.js';
import { makeBumpNormal, makeDot } from './textures.js';

/**
 * Stand-in bean, built in code: an ellipsoid with a flatter face, a centre crease
 * and a generated normal map. A GLB at public/models/bean.glb replaces it.
 */
export function makeBeanGeometry(widthSegments, heightSegments) {
  const g = new SphereGeometry(1, widthSegments, heightSegments);
  g.rotateZ(Math.PI / 2); // poles become the tips of the bean, on the X axis
  const pos = g.attributes.position;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const x = v.x;
    const taper = 1 - 0.13 * x * x;
    let z = v.z * 0.7 * taper;
    let y = v.y;
    if (y >= 0) {
      y *= 0.5 * taper;
    } else {
      y *= 0.3 * taper;
      const along = smooth(1.0, 0.7, Math.abs(x));
      const centre = 0.05 * Math.sin(x * 2.6);
      const dz = z - centre;
      y += 0.17 * Math.exp(-(dz * dz) / (2 * 0.055 * 0.055)) * along;
      const lip = Math.abs(dz) - 0.13;
      y -= 0.03 * Math.exp(-(lip * lip) / (2 * 0.05 * 0.05)) * along;
    }
    pos.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  // Weld normals across the UV seam so no line shows down the bean.
  const normal = g.attributes.normal;
  const row = widthSegments + 1;
  const a = new Vector3();
  const b = new Vector3();
  for (let r = 0; r <= heightSegments; r++) {
    const i0 = r * row;
    const i1 = r * row + widthSegments;
    a.fromBufferAttribute(normal, i0);
    b.fromBufferAttribute(normal, i1);
    a.add(b).normalize();
    normal.setXYZ(i0, a.x, a.y, a.z);
    normal.setXYZ(i1, a.x, a.y, a.z);
  }
  return g;
}

/** Opposite the middle of the S9 camera arc, which runs from -0.35 to -0.35 + PI / 2. */
const FINALE_AXIS = -0.35 + Math.PI / 4 + Math.PI;

const GREEN = new Color('#a9a678');
const TAN = new Color('#b58a52');
const ROAST = new Color('#3a2014');

let kit = null;
let users = 0;

/** Shared by S1, S2 and S9. Disposed when the last of them lets go. */
export function acquireBeanKit(stage) {
  users++;
  if (kit) return kit;
  const count = stage.cfg.beans;
  const rand = rng(90210);

  const normalMap = makeBumpNormal(128, 2.2, 11);
  normalMap.repeat.set(4, 2);
  const material = new MeshStandardMaterial({
    color: GREEN.clone(),
    roughness: 0.85,
    metalness: 0,
    normalMap,
    normalScale: new Vector2(0.55, 0.55),
  });

  const heroGeometry = makeBeanGeometry(64, 40);
  const hero = new Mesh(heroGeometry, material);
  hero.scale.setScalar(0.82);

  const lodGeometry = makeBeanGeometry(18, 12);
  const inst = new InstancedMesh(lodGeometry, material, count);
  inst.instanceMatrix.setUsage(DynamicDrawUsage);
  inst.frustumCulled = false;

  // Precomputed paths. Every bean has a resting place around the hero and a start far in depth.
  const beans = [];
  const tint = new Color();
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const radius = 1.9 + Math.pow(rand(), 0.7) * 5.2;
    const height = (rand() - 0.5) * 4.6;
    const end = new Vector3(Math.cos(a) * radius, height, Math.sin(a) * radius * 0.9 - 0.4);
    const start = end.clone().multiplyScalar(2.2).add(new Vector3((rand() - 0.5) * 8, (rand() - 0.5) * 6, -26 - rand() * 18));
    // Finale: a wedge on the far side of the cup from the S9 camera, so beans stay behind it
    // through the whole 90 degree orbit and never cross in front.
    const fa = FINALE_AXIS + (rand() - 0.5) * 1.5;
    const fr = 3.4 + rand() * 7.5;
    const finale = new Vector3(Math.sin(fa) * fr, (rand() - 0.45) * 6.2, Math.cos(fa) * fr);
    beans.push({
      start,
      end,
      finale,
      delay: rand() * 0.42,
      axis: new Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(),
      angle: rand() * Math.PI * 2,
      speed: 0.15 + rand() * 0.5,
      phase: rand() * Math.PI * 2,
      scale: 0.2 + rand() * 0.14,
      drop: 7 + rand() * 9,
    });
    const shade = 0.82 + rand() * 0.18;
    inst.setColorAt(i, tint.setRGB(shade, shade, shade));
  }
  inst.instanceColor.needsUpdate = true;

  const m = new Matrix4();
  const q = new Quaternion();
  const p = new Vector3();
  const s = new Vector3();

  kit = {
    hero,
    inst,
    material,
    count,

    /** 0 is pale green, 1 is dark roast. Colour and roughness move together. */
    setRoast(t) {
      if (t < 0.5) material.color.copy(GREEN).lerp(TAN, t * 2);
      else material.color.copy(TAN).lerp(ROAST, (t - 0.5) * 2);
      material.roughness = lerp(0.86, 0.46, t);
    },

    /** S2: beans drift in from depth, scatter, then fall away. */
    layoutJourney(drift, fall, time) {
      for (let i = 0; i < count; i++) {
        const b = beans[i];
        const t = clamp((drift - b.delay) / (1 - 0.42));
        if (t <= 0) {
          m.makeScale(0, 0, 0);
          inst.setMatrixAt(i, m);
          continue;
        }
        const e = 1 - Math.pow(1 - t, 3);
        p.lerpVectors(b.start, b.end, e);
        p.y += Math.sin(time * 0.5 + b.phase) * 0.06 - fall * fall * b.drop;
        q.setFromAxisAngle(b.axis, b.angle + time * b.speed * 0.6 + e * 3.0 + fall * 4.0);
        s.setScalar(b.scale);
        m.compose(p, q, s);
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
    },

    /** S9: beans hang in a loose shell behind and around the cup. */
    layoutFinale(time) {
      for (let i = 0; i < count; i++) {
        const b = beans[i];
        p.copy(b.finale);
        p.y += Math.sin(time * 0.35 + b.phase) * 0.18;
        p.x += Math.cos(time * 0.22 + b.phase) * 0.1;
        q.setFromAxisAngle(b.axis, b.angle + time * b.speed * 0.5);
        s.setScalar(b.scale * 1.1);
        m.compose(p, q, s);
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
  };
  kit.dispose = () => {
    hero.removeFromParent();
    inst.removeFromParent();
    heroGeometry.dispose();
    lodGeometry.dispose();
    material.dispose();
    normalMap.dispose();
    inst.dispose();
  };
  return kit;
}

export function releaseBeanKit() {
  users = Math.max(0, users - 1);
  if (users === 0 && kit) {
    kit.dispose();
    kit = null;
  }
}

/** Dust drifting through the light. An idle loop: it only moves while its scene is on screen. */
export function makeDust(count, color) {
  const rand = rng(4242);
  const position = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    position[i * 3] = (rand() - 0.5) * 9;
    position[i * 3 + 1] = rand() * 7 - 2;
    position[i * 3 + 2] = (rand() - 0.5) * 9;
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = rand();
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 4));
  const sprite = makeDot(64);
  const uniforms = {
    uTime: { value: 0 },
    uSize: { value: 60 },
    uOpacity: { value: 0 },
    uColor: { value: color.clone() },
    uMap: { value: sprite },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime, uSize;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + 2.0 + uTime * (0.02 + aSeed.x * 0.05), 7.0) - 2.0;
        p.x += sin(uTime * 0.21 + aSeed.y * 6.283) * 0.18;
        p.z += cos(uTime * 0.17 + aSeed.z * 6.283) * 0.18;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.35 + aSeed.w) / max(0.5, -mv.z);
        // brighter inside the beam: it falls from the upper left toward the origin
        float beam = exp(-pow(length(p.xz - vec2(-1.7, 1.3) * (p.y / 2.4)) / 1.5, 2.0));
        vAlpha = (0.25 + 0.75 * beam) * (0.5 + 0.5 * sin(uTime * (0.6 + aSeed.w) + aSeed.x * 20.0));
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D uMap;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vAlpha;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a * vAlpha * uOpacity;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  return {
    points,
    uniforms,
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
      sprite.dispose();
    },
  };
}

/** The visible spotlight cone, from the key light down to the subject. */
export function makeCone(lightPosition, color) {
  const length = lightPosition.length() * 1.45;
  const radius = Math.tan(0.4) * length;
  const geometry = new ConeGeometry(radius, length, 48, 1, true);
  geometry.translate(0, -length / 2, 0); // apex at the mesh origin
  const uniforms = { uOpacity: { value: 0 }, uColor: { value: color.clone() }, uLength: { value: length } };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vAlong;
      uniform float uLength;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vView = normalize(-mv.xyz);
        vAlong = -position.y / uLength;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vView;
      varying float vAlong;
      void main() {
        float facing = pow(abs(dot(normalize(vNormal), normalize(vView))), 2.2);
        float fall = pow(1.0 - vAlong, 1.6) * smoothstep(0.0, 0.06, vAlong);
        float a = facing * fall * uOpacity * 0.2;
        gl_FragColor = vec4(uColor, a);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.position.copy(lightPosition);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), lightPosition.clone().multiplyScalar(-1).normalize());
  mesh.renderOrder = 5;
  return {
    mesh,
    uniforms,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
