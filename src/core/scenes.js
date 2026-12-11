import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

import { S6_LEAD, SCENES, SEQ } from './ids.js';

export { SCENES, SEQ };

/**
 * Every value a scene animates lives in one plain object, and only that scene's
 * timeline writes to it. The director reads these objects to draw a frame.
 */
export function createStates() {
  return {
    s1: { cone: 0, dolly: 0, focus: 0 },
    s2: { spin: 0, orbit: 0, closer: 0, drift: 0, roast: 0, fall: 0, smoke: 0 },
    s3: { frame: 0, clear: 0, embers: 0, smoke: 0 },
    s4: { frame: 0, clear: 0, push: 0, steam: 0, wipe: 0 },
    s5: { frame: 0, clear: 0, zoom: 0 },
    s6: { x: 0, fade: 0, tilt: 0, black: 0 },
    s7: { frame: 0, clear: 0 },
    s8: { out: 0 },
    s9: { orbit: 0 },
  };
}

/** S6 runs its products over this share of the timeline. The rest is the dip to black. */
export const S6_SPAN = 0.94;

/**
 * Builds the nine scene timelines. Each one has a fixed duration of 1, every tween
 * is linear, and one ScrollTrigger ties it to its section.
 */
export function buildTimelines({ sections, states, scrub, onUpdate, phone }) {
  const vh = window.innerHeight;
  const S = states;
  const count = sections[5].querySelectorAll('.product').length || 7;
  const xMax = count - 0.3 + S6_LEAD;

  const tls = sections.map((section) => {
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      onUpdate,
      scrollTrigger: { trigger: section, start: 'top top', end: 'bottom top', scrub },
    });
    tl.to({}, { duration: 1 }, 0);
    return tl;
  });

  /** Linear tween of one state value between two points of the scene, 0 to 1. */
  const T = (i, key, to, a, b) => {
    const obj = S[SCENES[i]];
    tls[i].fromTo(obj, { [key]: obj[key] }, { [key]: to, duration: b - a, immediateRender: false }, a);
  };

  // S1 The dark opening
  T(0, 'cone', 1, 0, 0.3);
  T(0, 'dolly', 1, 0, 1);
  T(0, 'focus', 1, 0.1, 0.75);

  // S2 The bean journey
  T(1, 'spin', 1, 0, 1);
  T(1, 'orbit', 1, 0, 1);
  T(1, 'closer', 1, 0, 1);
  T(1, 'drift', 1, 0.3, 0.8);
  T(1, 'roast', 1, 0.6, 0.85);
  T(1, 'fall', 1, 0.86, 1);
  T(1, 'smoke', 1, 0.88, 1);

  // S3 The roast
  T(2, 'clear', 1, 0, 0.1);
  T(2, 'frame', 1, 0, 1);
  T(2, 'embers', 1, 0.04, 0.2);
  T(2, 'smoke', 1, 0.9, 1);

  // S4 The perfect espresso
  T(3, 'clear', 1, 0, 0.08);
  T(3, 'frame', 1, 0, 1);
  T(3, 'push', 1, 0, 0.15);
  T(3, 'steam', 1, 0.66, 0.8);
  T(3, 'wipe', 1, 0.9, 1);

  // S5 Latte art
  T(4, 'clear', 1, 0, 0.08);
  T(4, 'frame', 1, 0, 0.92);
  T(4, 'zoom', 1, 0, 1);

  // S6 The signature collection. x counts products: 0 is the first, 1 the second.
  const px = (x) => (x / xMax) * S6_SPAN;
  T(5, 'fade', 1, 0, px(0.09));
  T(5, 'tilt', 1, px(0.09), px(0.42));
  T(5, 'x', xMax, 0, S6_SPAN);
  T(5, 'black', 1, S6_SPAN, 1);

  // S7 The cafe reveal. The walk ends while S8 is halfway up the screen.
  const h7 = sections[6].offsetHeight || vh * 2.5;
  const free7 = Math.max(0.3, 1 - vh / h7);
  const end7 = Math.min(1, free7 + (1 - free7) * 0.5);
  T(6, 'clear', 1, 0, 0.07);
  T(6, 'frame', 1, 0, end7);

  // S8 The human experience. Only the fade toward S9 is scrubbed.
  T(7, 'out', 1, 0.5, 0.95);
  tls[7].fromTo(sections[7].querySelector('.s8'), { opacity: 1 }, { opacity: 0, duration: 0.4, immediateRender: false }, 0.58);

  // S9 Final brand reveal
  T(8, 'orbit', 1, 0, 1);

  /* ---- text: one line-by-line mask reveal for the whole site, scrubbed with the scene ---- */
  const plan = {
    s1: { in: null, out: [0.74, 0.92] },
    s2: { in: [0.06, 0.2], out: [0.72, 0.84] },
    s3: { in: [0.1, 0.24], out: [0.76, 0.88] },
    s4: { in: [0.1, 0.22], out: [0.76, 0.88] },
    s5: { in: [0.1, 0.22], out: [0.74, 0.86] },
    s7: { in: [0.1, 0.2], out: [Math.max(0.3, end7 - 0.22), end7 - 0.08] },
    s9: { in: phone ? [0, 0.07] : [0, 0.11], out: null },
  };
  // Lines travel a little more than their own height, so descenders clear the mask too.
  const HIDE = 135;
  const textTweens = sections.map(() => []);
  const splits = sections.map(() => []);

  const lineTween = (i, lines, from, to, a, b, immediate) => {
    if (!lines.length) return;
    const d = b - a;
    const tween = gsap.fromTo(
      lines,
      { yPercent: from },
      { yPercent: to, duration: d * 0.6, stagger: { amount: d * 0.4 }, ease: 'none', immediateRender: immediate }
    );
    tls[i].add(tween, a);
    textTweens[i].push(tween);
  };
  const propTween = (i, target, from, to, a, b, immediate) => {
    if (!target || (target.length !== undefined && !target.length)) return;
    const tween = gsap.fromTo(target, from, { ...to, duration: Math.max(0.001, b - a), ease: 'none', immediateRender: immediate });
    tls[i].add(tween, a);
    textTweens[i].push(tween);
  };
  const split = (i, el) => {
    // Headings may carry the label SplitText adds. Paragraphs may not, so they are left as plain text.
    const aria = /^H[1-6]$/.test(el.tagName) ? 'auto' : 'none';
    const sp = SplitText.create(el, { type: 'lines', mask: 'lines', linesClass: 'ln', aria });
    splits[i].push(sp);
    el.classList.add('is-split');
    return sp.lines;
  };

  function applyText(i) {
    const id = SCENES[i];
    const section = sections[i];
    for (const t of textTweens[i]) {
      tls[i].remove(t);
      t.kill();
    }
    textTweens[i] = [];
    for (const sp of splits[i]) sp.revert();
    splits[i] = [];
    if (id === 's8') return;

    if (id === 's6') {
      const heading = split(i, section.querySelector('#s6-h'));
      lineTween(i, heading, HIDE, 0, px(0.4), px(0.52), true);
      lineTween(i, heading, 0, -HIDE, px(xMax - 0.15), px(xMax), false);
      section.querySelectorAll('.product').forEach((product, k) => {
        const lines = [];
        product.querySelectorAll('[data-reveal]').forEach((el) => lines.push(...split(i, el)));
        const a = k === 0 ? 0.44 : k + S6_LEAD + 0.05;
        lineTween(i, lines, HIDE, 0, px(a), px(a + 0.16), true);
        lineTween(i, lines, 0, -HIDE, px(k + S6_LEAD + 0.55), px(k + S6_LEAD + 0.7), false);
      });
      const cta = section.querySelectorAll('[data-show]');
      propTween(i, cta, { autoAlpha: 0 }, { autoAlpha: 1 }, px(0.5), px(0.58), true);
      propTween(i, cta, { autoAlpha: 1 }, { autoAlpha: 0 }, px(xMax - 0.1), px(xMax), false);
    } else {
      const p = plan[id];
      const lines = [];
      section.querySelectorAll('[data-reveal]').forEach((el) => lines.push(...split(i, el)));
      const scrim = section.querySelectorAll('.scene__scrim, .scene__plate');
      const shows = section.querySelectorAll('[data-show]');
      if (p.in) {
        const [a, b] = p.in;
        lineTween(i, lines, HIDE, 0, a, b, true);
        propTween(i, scrim, { opacity: 0 }, { opacity: 1 }, a, b, true);
        propTween(i, shows, { autoAlpha: 0 }, { autoAlpha: 1 }, a + (b - a) * 0.6, b, true);
      }
      if (p.out) {
        const [a, b] = p.out;
        lineTween(i, lines, 0, -HIDE, a, b, false);
        propTween(i, scrim, { opacity: 1 }, { opacity: 0 }, a, b, false);
        propTween(i, shows, { autoAlpha: 1 }, { autoAlpha: 0 }, a, a + (b - a) * 0.4, false);
      }
    }
    // Render the new tweens at the current scroll position.
    tls[i].render(tls[i].totalTime(), true, true);
  }

  const applyAllText = () => sections.forEach((_, i) => applyText(i));

  /* ---- S8 tiles: light parallax, translateY only, over the time the section is on screen ---- */
  const parallax = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: sections[7], start: 'top bottom', end: 'bottom top', scrub },
  });
  sections[7].querySelectorAll('.tile').forEach((tile) => {
    const k = parseFloat(tile.dataset.speed || '0.5') * (phone ? 28 : 70);
    parallax.fromTo(tile, { y: k }, { y: -k, duration: 1 }, 0);
  });

  /* ---- header progress line across the whole film ---- */
  const progress = gsap.fromTo(
    '.progress span',
    { scaleX: 0 },
    {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: { trigger: '#filmstrip', start: 'top top', end: 'bottom bottom', scrub: true },
    }
  );

  return {
    tls,
    xMax,
    count,
    applyAllText,
    destroy() {
      for (const list of textTweens) for (const t of list) t.kill();
      for (const list of splits) for (const sp of list) sp.revert();
      for (const tl of [...tls, parallax]) {
        tl.scrollTrigger && tl.scrollTrigger.kill();
        tl.kill();
      }
      progress.scrollTrigger && progress.scrollTrigger.kill();
      progress.kill();
      gsap.set('.progress span, .s8, .tile, .scene__scrim, .scene__plate, [data-show]', { clearProps: 'all' });
      ScrollTrigger.refresh();
    },
  };
}
