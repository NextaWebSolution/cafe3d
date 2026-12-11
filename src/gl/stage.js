import {
  Color,
  DirectionalLight,
  EquirectangularReflectionMapping,
  Group,
  HalfFloatType,
  NoToneMapping,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  SpotLight,
  UnsignedByteType,
  WebGLRenderer,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import {
  BloomEffect,
  DepthOfFieldEffect,
  EffectComposer,
  EffectPass,
  KernelSize,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
} from 'postprocessing';
import { createOverlay } from './overlay.js';
import manifest from '../data/assets.manifest.json';

/** Section 8 of the brief: what each device tier gets. */
export const TIERS = {
  desktop: { dpr: 2, dof: true, bloomHalf: false, msaa: 4, beans: 200, dust: 320, embers: 70, clearcoat: true },
  tablet: { dpr: 1.5, dof: false, bloomHalf: false, msaa: 0, beans: 120, dust: 200, embers: 44, clearcoat: true },
  phone: { dpr: 1.5, dof: false, bloomHalf: true, msaa: 0, beans: 60, dust: 120, embers: 28, clearcoat: false },
};

/** Reads the palette from the CSS custom properties, so it is defined in one place. */
export function palette() {
  const css = getComputedStyle(document.documentElement);
  const read = (name, fallback) => new Color((css.getPropertyValue(name) || fallback).trim() || fallback);
  return {
    black: read('--black', '#0b0908'),
    espresso: read('--espresso', '#2b1b12'),
    caramel: read('--caramel', '#b9783f'),
    gold: read('--gold', '#d8b98a'),
    cream: read('--cream', '#f3e9dc'),
    ivory: read('--ivory', '#fbf7f0'),
  };
}

let stage = null;

/** One renderer and one WebGL context for the whole page. */
export function getStage(canvas, context) {
  if (stage) return stage;

  const renderer = new WebGLRenderer({
    canvas,
    context,
    alpha: true,
    antialias: false,
    stencil: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = NoToneMapping;
  renderer.setClearColor(0x000000, 0);
  renderer.info.autoReset = false;

  const colors = palette();
  const scene = new Scene();
  scene.background = colors.black.clone();
  scene.environmentIntensity = 0.42;

  const camera = new PerspectiveCamera(30, 1, 0.1, 90);
  camera.position.set(0, 0.4, 12);

  // Low-key rig: warm key from upper left, cool rim from behind, nothing else.
  const key = new SpotLight(0xffd2a0, 320, 0, 0.44, 0.9, 2);
  key.position.set(-4.6, 6.4, 3.6);
  key.target.position.set(0, 0, 0);
  const rim = new DirectionalLight(0xb7caff, 2.1);
  rim.position.set(2.6, 3.0, -6.0);
  const pointer = new PointLight(0xfff0dc, 0, 14, 2);
  pointer.position.set(0, 1.2, 3.2);
  scene.add(key, key.target, rim, pointer);

  // One group per real-time world. Only one is visible at a time.
  const worlds = { A: new Group(), B: new Group(), C: new Group() };
  for (const g of Object.values(worlds)) {
    g.visible = false;
    scene.add(g);
  }

  // Atmosphere (light cone, dust) is drawn after post-processing with the same camera.
  // It writes no depth, so depth of field would otherwise smear it away with the background.
  const airScene = new Scene();
  const air = { A: new Group(), B: new Group(), C: new Group() };
  for (const g of Object.values(air)) {
    g.visible = false;
    airScene.add(g);
  }

  const overlay = createOverlay();

  let tierName = '';
  let cfg = TIERS.desktop;
  let composer = null;
  let passPlain = null;
  let passDof = null;
  let dof = null;
  let width = 1;
  let height = 1;
  let centre = { x: 0.5, y: 0.5 };
  let envTexture = null;
  let lastTime = 0;

  function buildComposer() {
    if (composer) composer.dispose();
    const gl = renderer.getContext();
    const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    composer = new EffectComposer(renderer, {
      frameBufferType: hdr ? HalfFloatType : UnsignedByteType,
      multisampling: Math.min(cfg.msaa, renderer.capabilities.maxSamples || 0),
    });
    composer.autoRenderToScreen = false;
    const renderPass = new RenderPass(scene, camera);
    renderPass.renderToScreen = false;
    composer.addPass(renderPass);

    // Bloom only on true highlights: the threshold sits at the top of the displayable range.
    const bloomOptions = cfg.bloomHalf
      ? { mipmapBlur: false, resolutionScale: 0.5, kernelSize: KernelSize.LARGE }
      : { mipmapBlur: true, radius: 0.72 };
    const makeBloom = () =>
      new BloomEffect({ luminanceThreshold: hdr ? 1.15 : 0.86, luminanceSmoothing: 0.18, intensity: 0.55, ...bloomOptions });
    const makeTone = () => new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

    passPlain = new EffectPass(camera, makeBloom(), makeTone());
    passPlain.renderToScreen = true;
    composer.addPass(passPlain);

    passDof = null;
    dof = null;
    if (cfg.dof) {
      dof = new DepthOfFieldEffect(camera, { focusDistance: 6, focusRange: 2.2, bokehScale: 3.5, resolutionScale: 0.5 });
      passDof = new EffectPass(camera, dof, makeBloom(), makeTone());
      passDof.renderToScreen = true;
      passDof.enabled = false;
      composer.addPass(passDof);
    }
    composer.setSize(width, height, false);
  }

  function applyCentre() {
    if (Math.abs(centre.x - 0.5) < 1e-4 && Math.abs(centre.y - 0.5) < 1e-4) camera.clearViewOffset();
    else camera.setViewOffset(width, height, (0.5 - centre.x) * width, (0.5 - centre.y) * height, width, height);
  }

  function loadEnvironment() {
    const entry = manifest.hdri;
    if (!entry) return Promise.resolve();
    const url = tierName === 'phone' && entry.mobile ? entry.mobile : entry.desktop;
    return new Promise((resolve) => {
      new HDRLoader().load(
        url,
        (texture) => {
          texture.mapping = EquirectangularReflectionMapping;
          const pmrem = new PMREMGenerator(renderer);
          const target = pmrem.fromEquirectangular(texture);
          if (envTexture) envTexture.dispose();
          envTexture = target.texture;
          scene.environment = envTexture;
          texture.dispose();
          pmrem.dispose();
          resolve();
        },
        undefined,
        () => resolve()
      );
    });
  }

  stage = {
    renderer,
    scene,
    camera,
    worlds,
    air,
    key,
    rim,
    pointer,
    overlay,
    colors,
    get cfg() {
      return cfg;
    },
    get tier() {
      return tierName;
    },
    get size() {
      return { width, height };
    },
    envReady: Promise.resolve(),

    setTier(name) {
      if (name === tierName) return;
      tierName = name;
      cfg = TIERS[name] || TIERS.desktop;
      overlay.setEmberCount(cfg.embers);
      stage.resize(true);
      buildComposer();
      stage.envReady = loadEnvironment();
    },

    resize(force = false) {
      const w = canvas.clientWidth || window.innerWidth;
      const h = canvas.clientHeight || window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, cfg.dpr);
      if (!force && w === width && h === height && dpr === renderer.getPixelRatio()) return false;
      width = w;
      height = h;
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      if (composer) composer.setSize(w, h, false);
      camera.aspect = w / h;
      applyCentre();
      camera.updateProjectionMatrix();
      overlay.setSize(w, h, dpr);
      return true;
    },

    /** Moves the optical centre: where on screen the look-at point lands, as viewport fractions. */
    setCentre(x, y) {
      if (Math.abs(x - centre.x) < 1e-5 && Math.abs(y - centre.y) < 1e-5) return;
      centre = { x, y };
      applyCentre();
      camera.updateProjectionMatrix();
    },

    setFocus(distance, range, bokeh) {
      if (!dof) return;
      dof.cocMaterial.focusDistance = distance;
      dof.cocMaterial.focusRange = range;
      dof.bokehScale = bokeh;
    },

    /**
     * mode 'A' | 'B' | 'C' draws that 3D world through the post-processing chain.
     * mode 'overlay' draws only the screen-space effects, transparent over the film canvas.
     */
    render({ mode, time, useDof = false }) {
      const dt = Math.min(0.1, Math.max(0, time - lastTime));
      lastTime = time;
      renderer.info.reset();
      worlds.A.visible = mode === 'A';
      worlds.B.visible = mode === 'B';
      worlds.C.visible = mode === 'C';
      if (mode === 'A' || mode === 'B' || mode === 'C') {
        if (passDof) {
          passDof.enabled = useDof;
          passPlain.enabled = !useDof;
        }
        composer.render(dt);
        air.A.visible = mode === 'A';
        air.B.visible = mode === 'B';
        air.C.visible = mode === 'C';
        if (air[mode].children.length) {
          const auto = renderer.autoClear;
          renderer.autoClear = false;
          renderer.setRenderTarget(null);
          renderer.render(airScene, camera);
          renderer.autoClear = auto;
        }
      } else {
        renderer.setRenderTarget(null);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, false, false);
      }
      if (overlay.active) overlay.render(renderer);
      return renderer.info.render;
    },

    memory() {
      return renderer.info.memory;
    },
  };
  return stage;
}
