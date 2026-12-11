import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import manifest from '../data/assets.manifest.json';
import { bus } from './bus.js';
import { flags } from './env.js';
import { SCENES, buildTimelines, createStates } from './scenes.js';
import { compose } from './director.js';
import { SceneManager } from './manager.js';
import { FilmPlayer } from '../film/player.js';
import { switchToStatic } from './static.js';

gsap.registerPlugin(ScrollTrigger, SplitText);

let stagePromise = null;
let stageRef = null;
let session = null;
let stopped = false;

/**
 * three, postprocessing and the stage load after the first paint, in their own chunk.
 * The WebGL context is requested first, on the page's one GL canvas. If the browser
 * refuses, nothing 3D is downloaded and the still presentation takes over.
 */
function loadStage() {
  if (!stagePromise) {
    const canvas = document.getElementById('gl');
    let gl = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: true,
        antialias: false,
        stencil: false,
        depth: false,
        premultipliedAlpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      gl = null;
    }
    stagePromise = gl
      ? import('../gl/stage.js').then((m) => {
          stageRef = m.getStage(canvas, gl);
          return stageRef;
        })
      : Promise.reject(new Error('WebGL 2 is not available'));
    stagePromise.catch(() => {});
  }
  return stagePromise;
}

export function startFilm() {
  ScrollTrigger.config({ ignoreMobileResize: true });
  const mm = gsap.matchMedia();
  // Every breakpoint and motion-preference branch lives here, so it reverts cleanly.
  mm.add(
    {
      all: 'all',
      desktop: '(min-width: 1024px) and (pointer: fine)',
      phone: '(max-width: 767.98px), (max-height: 500px) and (pointer: coarse)',
      fine: '(pointer: fine)',
      portrait: '(orientation: portrait)',
      reduce: '(prefers-reduced-motion: reduce)',
    },
    (context) => {
      if (stopped) return undefined;
      const c = context.conditions;
      if (c.reduce) {
        stopFilm('reduced-motion');
        return undefined;
      }
      const tier = c.desktop ? 'desktop' : c.phone ? 'phone' : 'tablet';
      session = createSession({ tier, fine: c.fine, set: tier === 'phone' || (tier === 'tablet' && c.portrait) ? 'mobile' : 'desktop' });
      return () => {
        if (session) session.destroy();
        session = null;
      };
    }
  );
}

/** Leaves the film for the still presentation: reduced motion, no WebGL, or a slow device. */
function stopFilm(reason) {
  if (stopped) return;
  stopped = true;
  const current = bus.current;
  if (session) session.destroy();
  session = null;
  switchToStatic(reason, current);
}

function createSession({ tier, fine, set }) {
  const html = document.documentElement;
  const sections = SCENES.map((id) => document.getElementById(id));
  const states = createStates();
  const glCanvas = document.getElementById('gl');
  const filmCanvas = document.getElementById('film');
  const grain = document.querySelector('.fx-grain');
  let alive = true;
  let dirty = true;
  const invalidate = () => {
    dirty = true;
  };

  bus.tier = tier;
  html.dataset.tier = tier;

  /* ---- smooth wheel scrolling on fine pointers only. Touch scrolling stays native. ---- */
  let lenis = null;
  let lenisTick = null;
  if (fine) {
    lenis = new Lenis({ autoRaf: false });
    lenis.on('scroll', ScrollTrigger.update);
    lenisTick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(lenisTick);
    gsap.ticker.lagSmoothing(0);
  }
  bus.lenis = lenis;

  /* ---- layers ---- */
  const film = new FilmPlayer(filmCanvas, { dprCap: tier === 'desktop' ? 2 : 1.5, set, manifest });
  film.onPoster = invalidate;
  let stage = null;

  const timelines = buildTimelines({ sections, states, scrub: fine ? true : 0.5, onUpdate: invalidate, phone: tier === 'phone' });
  const { tls } = timelines;

  const ctx = {
    manifest,
    tier,
    set,
    fine,
    states,
    film,
    invalidate,
    stage: () => loadStage().then((s) => (alive ? s : Promise.reject(new Error('session ended')))),
  };
  const manager = new SceneManager(ctx);

  /* ---- which sections are on screen: gates the idle loops ---- */
  const visible = SCENES.map(() => false);
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) visible[SCENES.indexOf(entry.target.id)] = entry.isIntersecting;
      invalidate();
    },
    { rootMargin: '0px' }
  );
  sections.forEach((s) => observer.observe(s));

  /* ---- text: split once fonts are in, split again when the width changes ---- */
  let textReady = false;
  const fontsReady = Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise((r) => setTimeout(r, 1500))]);
  fontsReady.then(() => {
    if (!alive) return;
    timelines.applyAllText();
    textReady = true;
    ScrollTrigger.refresh();
    invalidate();
  });
  let lastWidth = window.innerWidth;
  let resizeTimer = 0;
  const onResize = () => {
    film.resize();
    if (stage) stage.resize();
    invalidate();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (!alive) return;
      if (textReady && window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth;
        timelines.applyAllText();
        ScrollTrigger.refresh();
      }
      film.resize();
      if (stage) stage.resize();
      invalidate();
    }, 180);
  };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);

  /* ---- GL stage, with the slow-device check over its first second ---- */
  const probe = { start: 0, frames: 0, done: flags.glForce };
  loadStage()
    .then((s) => {
      if (!alive) return;
      s.setTier(tier);
      stage = s;
      invalidate();
    })
    .catch((err) => {
      if (!alive) return;
      console.warn('WebGL is not available, showing the still presentation.', err);
      stopFilm('no-webgl');
    });

  /* ---- render on demand ---- */
  const view = { states, tls, film, manager, visible, tier, set, manifest, stage: null, time: 0, p: [], current: 0 };
  let lastGlOpacity = -1;
  let lastFilmVisible = null;
  let lastCurrent = -1;
  let idleSkip = 0;
  let fpsTime = 0;
  let fpsFrames = 0;

  const frame = (time, deltaMs) => {
    if (!alive || document.hidden) return;

    // Slow-device check: average frame time across the first second of real rendering.
    if (stage && !probe.done) {
      if (!probe.start) probe.start = time;
      probe.frames++;
      dirty = true;
      if (time - probe.start >= 1) {
        probe.done = true;
        const average = ((time - probe.start) * 1000) / Math.max(1, probe.frames - 1);
        bus.stats.probeMs = average;
        if (average > 40) {
          stopFilm('slow');
          return;
        }
      }
    }

    fpsFrames++;
    if (time - fpsTime >= 0.5) {
      bus.stats.fps = fpsFrames / (time - fpsTime);
      fpsTime = time;
      fpsFrames = 0;
    }

    if (!dirty && !view.idle) return;
    // Idle loops alone run at half rate away from desktop, to leave headroom for scrolling.
    if (!dirty && view.idle && tier !== 'desktop' && idleSkip++ % 2) return;
    dirty = false;

    const t0 = performance.now();
    view.time = time;
    view.stage = stage;
    compose(view);
    manager.update(view.current, view.p[view.current]);

    film.draw();

    if (stage) {
      stage.overlay.set(view.fx);
      if (view.mode !== 'none' || lastCurrent !== view.current) {
        const info = stage.render({ mode: view.mode === 'none' ? 'overlay' : view.mode, time, useDof: view.useDof });
        bus.stats.calls = info.calls;
        bus.stats.triangles = info.triangles;
        const mem = stage.memory();
        bus.stats.geometries = mem.geometries;
        bus.stats.textures = mem.textures;
      }
    }
    if (view.glOpacity !== lastGlOpacity) {
      lastGlOpacity = view.glOpacity;
      glCanvas.style.opacity = view.glOpacity >= 1 ? '' : view.glOpacity.toFixed(3);
    }
    if (view.filmVisible !== lastFilmVisible) {
      lastFilmVisible = view.filmVisible;
      filmCanvas.style.visibility = view.filmVisible ? '' : 'hidden';
    }
    if (view.current !== lastCurrent) {
      if (lastCurrent >= 0) sections[lastCurrent].classList.remove('is-current');
      sections[view.current].classList.add('is-current');
      lastCurrent = view.current;
    }
    // Shared grain shifts with each drawn frame, so film and 3D carry the same moving texture.
    if (tier === 'desktop' && grain) grain.style.backgroundPosition = `${(time * 977) % 220}px ${(time * 613) % 220}px`;

    if (view.keepAlive) dirty = true;

    bus.current = view.current;
    for (let i = 0; i < SCENES.length; i++) bus.progress[SCENES[i]] = view.p[i];
    bus.stats.frameMs = performance.now() - t0;
    bus.stats.deltaMs = deltaMs;
    bus.stats.glMode = view.mode;
    bus.stats.film = view.filmScene;
    bus.stats.loaded = manager.loadedIds();
    bus.emitFrame();
  };
  gsap.ticker.add(frame);

  const onVisibility = () => {
    if (!document.hidden) invalidate();
  };
  document.addEventListener('visibilitychange', onVisibility);

  return {
    destroy() {
      alive = false;
      gsap.ticker.remove(frame);
      if (lenisTick) gsap.ticker.remove(lenisTick);
      if (lenis) lenis.destroy();
      bus.lenis = null;
      observer.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(resizeTimer);
      manager.dispose();
      timelines.destroy();
      film.dispose();
      sections.forEach((s) => s.classList.remove('is-current'));
      glCanvas.style.opacity = '';
      filmCanvas.style.visibility = '';
    },
  };
}
