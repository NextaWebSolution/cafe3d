/**
 * One scroll-scrubbed image sequence.
 *
 * Every frame is fetched once and kept as a compressed blob. Only a window of frames
 * around the playhead is decoded to bitmaps, because 150 decoded 1600 px frames would
 * need about 860 MB. When the wanted frame is not ready, the nearest decoded one is used.
 */
export class Sequence {
  constructor({ id, meta, set, windowSize = 8, onFrame }) {
    this.id = id;
    this.meta = meta;
    this.set = set;
    this.count = meta[set].count || meta.count;
    this.w = meta[set].w;
    this.h = meta[set].h;
    this.dir = `seq/${id}/${set}/`;
    this.v = meta.v || '0';
    this.windowSize = windowSize;
    this.onFrame = onFrame || (() => {});
    this.blobs = new Array(this.count).fill(null);
    this.bitmaps = new Map();
    this.decoding = new Set();
    this.queue = [];
    this.active = 0;
    this.loaded = 0;
    this.failed = new Map();
    this.target = 0;
    this.pinned = -1;
    this.disposed = false;
  }

  url(i) {
    return `${this.dir}${String(i + 1).padStart(4, '0')}.webp?v=${this.v}`;
  }

  indexFor(progress) {
    return Math.max(0, Math.min(this.count - 1, Math.round(progress * (this.count - 1))));
  }

  /** Every 4th frame first, nearest to the playhead first, then the gaps. */
  start(target = 0) {
    this.target = target;
    const byDistance = (a, b) => Math.abs(a - target) - Math.abs(b - target);
    const all = Array.from({ length: this.count }, (_, i) => i);
    const coarse = all.filter((i) => i % 4 === 0).sort(byDistance);
    const rest = all.filter((i) => i % 4 !== 0).sort(byDistance);
    this.queue = [...coarse, ...rest];
    for (let k = 0; k < 6; k++) this.pump();
  }

  pump() {
    if (this.disposed || this.active >= 6 || !this.queue.length) return;
    const i = this.queue.shift();
    this.active++;
    fetch(this.url(i))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (this.disposed) return;
        this.blobs[i] = blob;
        this.loaded++;
        if (Math.abs(i - this.target) <= this.windowSize || this.bitmaps.size === 0) this.onFrame();
      })
      .catch(() => {
        const tries = (this.failed.get(i) || 0) + 1;
        this.failed.set(i, tries);
        if (tries < 3 && !this.disposed) this.queue.push(i);
      })
      .finally(() => {
        this.active--;
        this.pump();
      });
  }

  nearestLoaded(idx) {
    for (let d = 0; d < this.count; d++) {
      if (idx - d >= 0 && this.blobs[idx - d]) return idx - d;
      if (idx + d < this.count && this.blobs[idx + d]) return idx + d;
    }
    return -1;
  }

  /** Call on every composed frame with the wanted index. Keeps the decode window around it. */
  want(idx) {
    this.target = idx;
    const W = this.windowSize;
    this.decode(idx);
    for (let d = 1; d <= W; d++) {
      this.decode(idx + d);
      this.decode(idx - d);
    }
    if (!this.blobs[idx]) {
      const n = this.nearestLoaded(idx);
      this.pinned = n;
      if (n >= 0) this.decode(n);
    } else {
      this.pinned = -1;
    }
    for (const [k, bitmap] of this.bitmaps) {
      if (Math.abs(k - idx) > W + 4 && k !== this.pinned) {
        bitmap.close();
        this.bitmaps.delete(k);
      }
    }
  }

  decode(j) {
    if (j < 0 || j >= this.count) return;
    if (!this.blobs[j] || this.bitmaps.has(j) || this.decoding.has(j) || this.decoding.size >= 4) return;
    this.decoding.add(j);
    createImageBitmap(this.blobs[j])
      .then((bitmap) => {
        this.decoding.delete(j);
        if (this.disposed || (Math.abs(j - this.target) > this.windowSize + 4 && j !== this.pinned)) {
          bitmap.close();
          return;
        }
        this.bitmaps.set(j, bitmap);
        this.onFrame();
      })
      .catch(() => this.decoding.delete(j));
  }

  /** The wanted bitmap, or the nearest decoded one. Null only before the first decode. */
  best(idx) {
    const exact = this.bitmaps.get(idx);
    if (exact) return { bitmap: exact, index: idx };
    let found = -1;
    let dist = Infinity;
    for (const k of this.bitmaps.keys()) {
      const d = Math.abs(k - idx);
      if (d < dist) {
        dist = d;
        found = k;
      }
    }
    return found >= 0 ? { bitmap: this.bitmaps.get(found), index: found } : null;
  }

  dispose() {
    this.disposed = true;
    this.queue.length = 0;
    for (const bitmap of this.bitmaps.values()) bitmap.close();
    this.bitmaps.clear();
    this.blobs.fill(null);
  }
}
