/**
 * Draws image-sequence frames on the 2D film canvas with cover-fit maths and
 * device-pixel-ratio scaling. It redraws only when the frame, zoom or size changes,
 * and it never clears to blank while a film scene is requested.
 */
export class FilmPlayer {
  constructor(canvas, { dprCap = 2, set = 'desktop', manifest }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.dprCap = dprCap;
    this.set = set;
    this.manifest = manifest;
    this.posters = new Map();
    this.req = null;
    this.last = '';
    this.onPoster = () => {};
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, this.dprCap);
    const bw = Math.max(1, Math.round(w * this.dpr));
    const bh = Math.max(1, Math.round(h * this.dpr));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
      this.last = '';
    }
    this.cw = w;
    this.ch = h;
  }

  posterUrl(id) {
    const meta = this.manifest.sequences[id];
    if (!meta) return null;
    return `seq/${id}/poster${this.set === 'mobile' ? '-m' : ''}.webp?v=${meta.v || '0'}`;
  }

  /** The first frame of a sequence, shown until its frames arrive. */
  poster(id) {
    let img = this.posters.get(id);
    if (!img) {
      const url = this.posterUrl(id);
      if (!url) return null;
      img = new Image();
      img.decoding = 'async';
      img.onload = () => this.onPoster();
      img.src = url;
      this.posters.set(id, img);
    }
    return img;
  }

  dropPoster(id) {
    this.posters.delete(id);
  }

  request(id, seq, progress = 0, zoom = 1) {
    this.req = id ? { id, seq, progress, zoom } : null;
  }

  /** Scale and offset, in CSS pixels, that cover-fit maps a frame of the given size with. */
  fit(fw, fh, zoom = 1) {
    const scale = Math.max(this.cw / fw, this.ch / fh) * zoom;
    return { scale, dx: (this.cw - fw * scale) / 2, dy: (this.ch - fh * scale) / 2 };
  }

  draw() {
    const r = this.req;
    if (!r) return;
    let src = null;
    let key = '';
    if (r.seq) {
      const idx = r.seq.indexFor(r.progress);
      r.seq.want(idx);
      const got = r.seq.best(idx);
      if (got) {
        src = got.bitmap;
        key = `${r.id}:${got.index}`;
      }
    }
    if (!src) {
      const img = this.poster(r.id);
      if (img && img.complete && img.naturalWidth) {
        src = img;
        key = `${r.id}:poster`;
      }
    }
    if (!src) return;
    key += `:${r.zoom.toFixed(4)}:${this.canvas.width}x${this.canvas.height}`;
    if (key === this.last) return;
    this.last = key;
    const sw = src.naturalWidth || src.width;
    const sh = src.naturalHeight || src.height;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const scale = Math.max(W / sw, H / sh) * r.zoom;
    const dw = sw * scale;
    const dh = sh * scale;
    this.ctx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
    this.shown = key;
  }

  dispose() {
    this.posters.clear();
    this.req = null;
  }
}
