import { bus } from '../core/bus.js';

/**
 * In-page links jump straight to their target instead of scrubbing through the whole film,
 * and move keyboard focus with them.
 */
export function initAnchors() {
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey) return;
    const id = link.getAttribute('href').slice(1);
    const target = id === 'top' || id === '' ? document.body : document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    const y = target === document.body ? 0 : Math.round(target.getBoundingClientRect().top + window.scrollY);
    if (bus.lenis) bus.lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
    if (target !== document.body) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
    history.replaceState(null, '', id && id !== 'top' ? `#${id}` : location.pathname + location.search);
  });
}
