import manifest from '../data/assets.manifest.json';
import menu from '../data/menu.json';
import { flags } from './env.js';
import { SEQ } from './ids.js';

/**
 * Every stand-in is labelled on screen. One flag hides all labels:
 * build with VITE_PLACEHOLDER_LABELS=false, or open the page with ?labels=0.
 */
export function initLabels() {
  const html = document.documentElement;
  if (!flags.labels) {
    html.classList.add('no-labels');
    return;
  }
  const lists = {
    s1: [],
    s2: [],
    s6: [],
    s9: [],
  };
  if (!manifest.models || !manifest.models.bean) {
    lists.s1.push('models/bean.glb (built in code)');
    lists.s2.push('models/bean.glb (built in code)');
  }
  if (!manifest.logo) {
    lists.s1.push('logo.svg (wordmark)');
    lists.s9.push('logo.svg (wordmark)');
  }
  if (!manifest.models || !manifest.models.cup) lists.s9.push('models/cup.glb (built in code)');
  const standins = menu.items.filter((item) => !(manifest.products && manifest.products[item.id]));
  if (standins.length) lists.s6.push(`${standins.length} product visuals (built in code)`);
  if (menu.items.some((item) => item.draft)) lists.s6.push('menu copy (draft), prices not set');

  for (const [scene, id] of Object.entries(SEQ)) {
    const meta = manifest.sequences[id];
    if (!meta) lists[scene] = [`footage for ${id} (no frames built)`];
    else if (meta.placeholder) lists[scene] = [`footage/${meta.clip} (${/\.mp4$/.test(meta.source || '') ? 'animated' : 'still'} stand-in)`];
  }
  for (const [scene, items] of Object.entries(lists)) {
    const frame = document.querySelector(`#${scene} .scene__frame`);
    if (!frame || !items.length) continue;
    const ul = document.createElement('ul');
    ul.className = 'ph';
    ul.setAttribute('aria-hidden', 'true');
    for (const text of items) {
      const li = document.createElement('li');
      li.textContent = `Placeholder: ${text}`;
      ul.append(li);
    }
    frame.append(ul);
  }

  for (const tile of document.querySelectorAll('.tile[data-loop]')) {
    const entry = manifest.loops && manifest.loops[tile.dataset.loop];
    if (entry && !entry.placeholder) continue;
    const chip = document.createElement('span');
    chip.className = 'ph-chip';
    chip.setAttribute('aria-hidden', 'true');
    chip.textContent = entry ? `Placeholder: loops/${tile.dataset.loop}.mp4` : `Missing: loops/${tile.dataset.loop}.mp4`;
    tile.prepend(chip);
  }

  const note = document.querySelector('[data-ph-note]');
  if (note && menu.items.some((item) => item.draft || item.price == null)) note.textContent = `Placeholder: ${note.dataset.phNote}`;
}
