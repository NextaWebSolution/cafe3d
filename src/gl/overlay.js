import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Vector2,
} from 'three';
import { rng } from '../core/env.js';

/**
 * Screen-space effects that cross scene boundaries: smoke, steam, heat haze, embers,
 * the gold light wipe and the dip to black. They are drawn straight to the canvas with
 * premultiplied alpha, after the 3D scene or on their own over the film canvas.
 */
const quadVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const quadFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform float uSmoke;      // phase 0..2: 0 clear, 1 fully covered, 2 clear again
uniform float uSmokeSeed;
uniform float uSteam;
uniform float uHaze;
uniform float uWipe;       // phase 0..2
uniform float uBlack;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return s;
}
vec4 over(vec4 top, vec4 under) {
  return top + under * (1.0 - top.a);
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec4 acc = vec4(0.0);

  // Heat haze: warm additive shimmer rising through the roast.
  if (uHaze > 0.001) {
    float n = fbm(vec2(p.x * 7.0, p.y * 2.6 - uTime * 0.55));
    float a = uHaze * 0.085 * smoothstep(0.42, 0.85, n) * smoothstep(0.0, 0.5, uv.y);
    acc.rgb += vec3(1.0, 0.56, 0.2) * a;
  }

  // Steam: thin wisps rising from the cup at the centre of the frame.
  if (uSteam > 0.001) {
    float column = exp(-pow((uv.x - 0.5) * aspect / 0.2, 2.0));
    float rise = smoothstep(0.46, 0.64, uv.y) * smoothstep(1.08, 0.72, uv.y);
    float n = fbm(vec2(p.x * 3.2 + sin(uv.y * 6.0 + uTime * 0.35) * 0.16 + uSmokeSeed, p.y * 2.3 - uTime * 0.22));
    float a = uSteam * column * rise * smoothstep(0.42, 0.78, n) * 0.5;
    acc = over(vec4(vec3(0.95, 0.92, 0.86) * a, a), acc);
  }

  // Smoke: rises to cover the frame, then keeps rising and thins out.
  if (uSmoke > 0.001 && uSmoke < 1.999) {
    float t = uTime * 0.04 + uSmokeSeed;
    float n = fbm(p * 1.5 + vec2(0.0, -uSmoke * 1.1 - t));
    float n2 = fbm(p * 3.4 + vec2(5.2, -uSmoke * 1.9 - t * 1.6) + n);
    float y = uv.y + (n - 0.5) * 0.55;
    float top = mix(-0.35, 1.45, min(uSmoke, 1.0));
    float bottom = mix(-0.45, 1.45, max(uSmoke - 1.0, 0.0));
    float band = smoothstep(top + 0.28, top - 0.28, y) * smoothstep(bottom - 0.28, bottom + 0.28, y);
    float full = 1.0 - smoothstep(0.0, 0.2, abs(uSmoke - 1.0));
    float dens = clamp(band * (0.55 + 0.95 * n2) + full, 0.0, 1.0);
    vec3 col = mix(vec3(0.085, 0.06, 0.045), vec3(0.40, 0.31, 0.235), n2 * n2 * 1.25);
    acc = over(vec4(col * dens, dens), acc);
  }

  // Gold light wipe: one diagonal band of light that covers, then uncovers, in the same direction.
  if (uWipe > 0.001 && uWipe < 1.999) {
    float d = dot(uv - 0.5, normalize(vec2(1.0, 0.32))) / 1.15 + 0.5;
    float s = 0.1;
    float hi = mix(-0.25, 1.25, clamp(uWipe, 0.0, 1.0));
    float lo = mix(-0.25, 1.25, clamp(uWipe - 1.0, 0.0, 1.0));
    float cover = smoothstep(lo - s, lo + s, d) * (1.0 - smoothstep(hi - s, hi + s, d));
    float edge = exp(-pow((d - hi) / 0.16, 2.0)) + exp(-pow((d - lo) / 0.16, 2.0));
    vec3 gold = mix(vec3(0.60, 0.42, 0.21), vec3(1.0, 0.92, 0.76), clamp(edge * 0.9 + 0.12, 0.0, 1.0));
    acc = over(vec4(gold * cover, cover), acc);
    acc.rgb += vec3(1.0, 0.84, 0.58) * edge * 0.35 * (1.0 - cover);
  }

  // Dip to black.
  if (uBlack > 0.001) {
    acc = vec4(acc.rgb * (1.0 - uBlack), uBlack + acc.a * (1.0 - uBlack));
  }

  gl_FragColor = acc;
}`;

const emberVertex = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uAmount;
uniform float uScale;
varying float vGlow;
void main() {
  float speed = 0.035 + aSeed.z * 0.09;
  float y = mod(aSeed.y * 1.4 + uTime * speed, 1.4) - 0.2;
  float x = aSeed.x * 2.0 - 1.0 + sin(uTime * (0.4 + aSeed.w) + aSeed.z * 6.283) * 0.05;
  gl_Position = vec4(x, y * 2.0 - 1.0, 0.0, 1.0);
  float flicker = 0.6 + 0.4 * sin(uTime * (3.0 + aSeed.w * 5.0) + aSeed.x * 40.0);
  vGlow = uAmount * flicker * smoothstep(1.2, 0.5, y) * smoothstep(-0.2, 0.05, y);
  gl_PointSize = (2.0 + aSeed.w * 6.0) * uScale;
}`;

const emberFragment = /* glsl */ `
precision highp float;
varying float vGlow;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  gl_FragColor = vec4(vec3(1.0, 0.52, 0.16) * a * a * vGlow, 0.0);
}`;

export function createOverlay(emberCount = 60) {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uRes: { value: new Vector2(1, 1) },
    uTime: { value: 0 },
    uSmoke: { value: 0 },
    uSmokeSeed: { value: 0 },
    uSteam: { value: 0 },
    uHaze: { value: 0 },
    uWipe: { value: 0 },
    uBlack: { value: 0 },
  };
  const quadMaterial = new ShaderMaterial({
    vertexShader: quadVertex,
    fragmentShader: quadFragment,
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), quadMaterial);
  quad.frustumCulled = false;
  quad.renderOrder = 2;
  scene.add(quad);

  let embers = null;
  let emberUniforms = null;
  function buildEmbers(count) {
    if (embers) {
      scene.remove(embers);
      embers.geometry.dispose();
      embers.material.dispose();
    }
    const rand = rng(1234);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rand();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('aSeed', new BufferAttribute(seed, 4));
    emberUniforms = { uTime: uniforms.uTime, uAmount: { value: 0 }, uScale: { value: 1 } };
    embers = new Points(
      geometry,
      new ShaderMaterial({
        vertexShader: emberVertex,
        fragmentShader: emberFragment,
        uniforms: emberUniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        // Additive over whatever is below, leaving the canvas alpha untouched.
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: OneFactor,
        blendDstAlpha: OneFactor,
      })
    );
    embers.frustumCulled = false;
    embers.renderOrder = 1;
    scene.add(embers);
  }
  buildEmbers(emberCount);

  const api = {
    scene,
    camera,
    active: false,
    setEmberCount: buildEmbers,
    setSize(w, h, dpr) {
      uniforms.uRes.value.set(w, h);
      emberUniforms.uScale.value = dpr;
    },
    /** @returns {boolean} whether anything needs drawing this frame */
    set({ time, smoke = 0, smokeSeed = 0, steam = 0, haze = 0, embers: amount = 0, wipe = 0, black = 0 }) {
      uniforms.uTime.value = time;
      uniforms.uSmoke.value = smoke;
      uniforms.uSmokeSeed.value = smokeSeed;
      uniforms.uSteam.value = steam;
      uniforms.uHaze.value = haze;
      uniforms.uWipe.value = wipe;
      uniforms.uBlack.value = black;
      emberUniforms.uAmount.value = amount;
      embers.visible = amount > 0.001;
      const quadOn =
        (smoke > 0.001 && smoke < 1.999) || steam > 0.001 || haze > 0.001 || (wipe > 0.001 && wipe < 1.999) || black > 0.001;
      quad.visible = quadOn;
      api.active = quadOn || embers.visible;
      return api.active;
    },
    render(renderer) {
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      renderer.autoClear = auto;
    },
    dispose() {
      quad.geometry.dispose();
      quadMaterial.dispose();
      embers.geometry.dispose();
      embers.material.dispose();
    },
  };
  return api;
}
