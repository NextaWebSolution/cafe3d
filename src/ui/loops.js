import manifest from '../data/assets.manifest.json';

/**
 * The S8 loops are ordinary muted videos. Nothing loads until a tile is near the
 * screen, and a loop plays only while at least half of it is visible.
 */
export function initLoops({ autoplay = true, small = false } = {}) {
  const tiles = [...document.querySelectorAll('.tile[data-loop]')];
  const videos = [];
  for (const tile of tiles) {
    const entry = manifest.loops && manifest.loops[tile.dataset.loop];
    const video = tile.querySelector('video');
    if (!entry || !video) continue;
    const v = entry.v ? `?v=${entry.v}` : '';
    video.poster = `${entry.poster}${v}`;
    video.dataset.src = `${small ? entry.small : entry.large}${v}`;
    video.controls = !autoplay;
    if (!autoplay) {
      video.preload = 'none';
      video.src = video.dataset.src;
    }
    videos.push(video);
  }
  if (!autoplay) return () => {};

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target;
        if (entry.intersectionRatio >= 0.5 && !document.hidden) {
          if (!video.getAttribute('src')) video.src = video.dataset.src;
          const playing = video.play();
          if (playing && playing.catch) playing.catch(() => {});
        } else if (!video.paused) {
          video.pause();
        }
      }
    },
    { threshold: [0, 0.5, 1] }
  );
  videos.forEach((v) => observer.observe(v));
  const onVisibility = () => {
    if (document.hidden) videos.forEach((v) => !v.paused && v.pause());
  };
  document.addEventListener('visibilitychange', onVisibility);

  return () => {
    observer.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    for (const video of videos) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
  };
}
