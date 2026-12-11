import manifest from '../data/assets.manifest.json';
import { bus } from '../core/bus.js';

/** One-shot cues, each tied to a point in a scene's progress. They fire on the way forward only. */
const CUES = [
  { id: 'beans-fall', scene: 's2', at: 0.86 },
  { id: 'roast', scene: 's3', at: 0.12 },
  { id: 'extraction', scene: 's4', at: 0.16 },
  { id: 'milk-pour', scene: 's5', at: 0.1 },
  { id: 'cup-on-wood', scene: 's6', at: 0.06 },
];

/**
 * Sound is off by default. The audio context is created, and files are fetched,
 * only after the first unmute. The choice is saved in localStorage.
 */
export function initSound() {
  const button = document.querySelector('[data-sound]');
  const files = manifest.sfx || {};
  if (!button || !Object.keys(files).length) return; // no audio files: the toggle stays hidden
  button.hidden = false;

  let on = false;
  let ctx = null;
  let master = null;
  let loading = null;
  const buffers = {};
  const last = {};
  try {
    on = localStorage.getItem('sound') === 'on';
  } catch {
    on = false;
  }
  const paint = () => button.setAttribute('aria-pressed', String(on));
  paint();

  const fade = (to) => {
    if (!ctx || !master) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(to, ctx.currentTime, 0.18);
  };

  function start() {
    if (ctx) {
      ctx.resume().then(() => fade(1));
      return loading;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    loading = Promise.all(
      Object.entries(files).map(async ([id, entry]) => {
        try {
          const res = await fetch(`${entry.file}?v=${entry.v || '0'}`);
          if (!res.ok) return;
          buffers[id] = await ctx.decodeAudioData(await res.arrayBuffer());
        } catch {
          /* a sound that fails to load is simply skipped */
        }
      })
    ).then(() => {
      if (buffers.ambience) {
        const source = ctx.createBufferSource();
        source.buffer = buffers.ambience;
        source.loop = true;
        source.loopStart = 0.06;
        source.loopEnd = Math.max(0.2, buffers.ambience.duration - 0.06);
        const gain = ctx.createGain();
        gain.gain.value = 0.32;
        source.connect(gain).connect(master);
        source.start();
      }
      if (on) fade(1);
    });
    return loading;
  }

  function stop() {
    if (!ctx) return;
    fade(0);
    setTimeout(() => {
      if (!on && ctx.state === 'running') ctx.suspend();
    }, 500);
  }

  function play(id) {
    if (!ctx || ctx.state !== 'running' || !buffers[id]) return;
    const source = ctx.createBufferSource();
    source.buffer = buffers[id];
    const gain = ctx.createGain();
    gain.gain.value = 0.7;
    source.connect(gain).connect(master);
    source.start();
  }

  button.addEventListener('click', () => {
    on = !on;
    try {
      localStorage.setItem('sound', on ? 'on' : 'off');
    } catch {
      /* the choice just will not persist */
    }
    paint();
    if (on) start();
    else stop();
  });

  // A saved "on" still needs a user gesture before any browser will play audio.
  if (on) {
    const arm = () => {
      window.removeEventListener('pointerdown', arm);
      window.removeEventListener('keydown', arm);
      if (on) start();
    };
    window.addEventListener('pointerdown', arm, { once: true });
    window.addEventListener('keydown', arm, { once: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (on) ctx.resume();
  });

  bus.onFrame(() => {
    for (const cue of CUES) {
      const p = bus.progress[cue.scene] || 0;
      const before = last[cue.id] === undefined ? p : last[cue.id];
      last[cue.id] = p;
      if (on && before < cue.at && p >= cue.at && p - before < 0.25) play(cue.id);
    }
  });
}
