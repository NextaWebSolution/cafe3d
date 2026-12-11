import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
} from 'three';
import { rng } from '../core/env.js';

/** Tileable fractal noise heights, 0 to 1. */
function noiseField(size, seed = 7) {
  const rand = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 0.5;
  for (const cells of [8, 16, 32]) {
    const grid = new Float32Array(cells * cells);
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = (x / size) * cells;
        const gy = (y / size) * cells;
        const x0 = Math.floor(gx);
        const y0 = Math.floor(gy);
        let fx = gx - x0;
        let fy = gy - y0;
        fx = fx * fx * (3 - 2 * fx);
        fy = fy * fy * (3 - 2 * fy);
        const x1 = (x0 + 1) % cells;
        const y1 = (y0 + 1) % cells;
        const a = grid[y0 * cells + x0];
        const b = grid[y0 * cells + x1];
        const c = grid[y1 * cells + x0];
        const d = grid[y1 * cells + x1];
        out[y * size + x] += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy);
      }
    }
    amp *= 0.5;
  }
  return out;
}

/** Fine surface bumps for beans and pastry, as a tileable normal map built in code. */
export function makeBumpNormal(size = 128, strength = 2.4, seed = 7) {
  const h = noiseField(size, seed);
  const data = new Uint8Array(size * size * 4);
  const at = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new DataTexture(data, size, size, RGBAFormat);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function asColor(c) {
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Soft round sprite for dust. */
export function makeDot(size = 64) {
  const [c, g] = canvas(size);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new CanvasTexture(c);
}

/** Baked contact shadow: a soft dark disc, used under every product and cup on all tiers. */
export function makeContactShadow(size = 256) {
  const [c, g] = canvas(size);
  const r = size / 2;
  const grad = g.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.5)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new CanvasTexture(c);
}

function crema(g, size, inner, outer) {
  const r = size / 2;
  const grad = g.createRadialGradient(r, r * 0.96, size * 0.05, r, r, r);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.78, outer);
  grad.addColorStop(1, '#3d2110');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  // fine speckle so the surface is not flat
  const rand = rng(21);
  for (let i = 0; i < 900; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r;
    g.fillStyle = `rgba(${rand() > 0.5 ? '255,236,205' : '60,30,12'},${0.03 + rand() * 0.05})`;
    g.beginPath();
    g.arc(r + Math.cos(a) * d, r + Math.sin(a) * d, 0.6 + rand() * 2.2, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * Stand-in latte art: a rosetta drawn in milk white on crema.
 * progress 0 is plain crema, 1 is the finished pattern, so the stand-in clip can show it forming.
 */
export function drawRosetta(g, size, progress = 1) {
  crema(g, size, '#c58b52', '#8a5327');
  const cx = size / 2;
  const ramp = (a, b) => Math.min(1, Math.max(0, (progress - a) / (b - a)));
  g.save();
  g.filter = `blur(${size / 260}px)`;
  g.strokeStyle = '#f6ead8';
  g.fillStyle = '#f6ead8';
  g.lineCap = 'round';
  // The first milk: a white pool that the leaves grow out of.
  const pool = ramp(0.04, 0.22) * (1 - ramp(0.3, 0.5));
  if (pool > 0) {
    g.globalAlpha = pool;
    g.beginPath();
    g.ellipse(cx, size * 0.5, size * 0.17 * ramp(0.04, 0.22), size * 0.13 * ramp(0.04, 0.22), 0, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
  }
  const leaves = 9;
  for (let k = 0; k < leaves; k++) {
    const t = k / (leaves - 1);
    const grown = ramp(0.2 + (1 - t) * 0.5, 0.3 + (1 - t) * 0.5); // the far leaves form first
    if (grown <= 0) continue;
    const y = size * (0.3 + t * 0.4);
    const half = size * (0.1 + 0.2 * Math.sin(Math.PI * (0.18 + t * 0.74))) * (0.4 + 0.6 * grown);
    g.globalAlpha = grown;
    g.lineWidth = size * (0.016 + 0.014 * Math.sin(Math.PI * t));
    g.beginPath();
    g.moveTo(cx - half, y + half * 0.42);
    g.quadraticCurveTo(cx, y - half * 0.78, cx + half, y + half * 0.42);
    g.stroke();
  }
  // heart at the top
  const heart = ramp(0.78, 0.88);
  if (heart > 0) {
    g.globalAlpha = heart;
    const hy = size * 0.25;
    const hs = size * 0.085 * (0.5 + 0.5 * heart);
    g.beginPath();
    g.moveTo(cx, hy + hs * 0.9);
    g.bezierCurveTo(cx - hs * 1.5, hy - hs * 0.2, cx - hs * 0.6, hy - hs * 1.2, cx, hy - hs * 0.35);
    g.bezierCurveTo(cx + hs * 0.6, hy - hs * 1.2, cx + hs * 1.5, hy - hs * 0.2, cx, hy + hs * 0.9);
    g.fill();
  }
  g.restore();
  // the pull-through: a thin crema line drawn down the stem at the very end
  const pull = ramp(0.88, 0.97);
  if (pull > 0) {
    g.save();
    g.filter = `blur(${size / 400}px)`;
    g.strokeStyle = '#9a6030';
    g.lineWidth = size * 0.008;
    g.beginPath();
    g.moveTo(cx, size * 0.27);
    g.lineTo(cx, size * (0.27 + 0.51 * pull));
    g.stroke();
    g.restore();
  }
}

/** Liquid surface textures for the code-built cups. */
export function makeLiquidTop(kind, size = 512) {
  const [c, g] = canvas(size);
  if (kind === 'latte') {
    drawRosetta(g, size, 1);
  } else if (kind === 'crema') {
    crema(g, size, '#b97a3c', '#7b4519');
    g.save();
    g.filter = `blur(${size / 90}px)`;
    g.strokeStyle = 'rgba(70,34,12,0.5)';
    g.lineWidth = size * 0.03;
    g.beginPath();
    g.arc(size * 0.47, size * 0.52, size * 0.27, 0.4, 4.4);
    g.stroke();
    g.restore();
  } else if (kind === 'mocha') {
    crema(g, size, '#7a4a2a', '#4a2613');
    g.save();
    g.filter = `blur(${size / 200}px)`;
    g.strokeStyle = '#f1e2cc';
    g.lineWidth = size * 0.012;
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.arc(size / 2, size / 2, size * (0.12 + k * 0.09), k * 1.3, k * 1.3 + 4.6);
      g.stroke();
    }
    g.restore();
  } else if (kind === 'cold') {
    crema(g, size, '#a8794d', '#6d4526');
  } else {
    // milk foam with a caramel lattice
    crema(g, size, '#f1e3cc', '#dcc4a2');
    g.save();
    g.filter = `blur(${size / 300}px)`;
    g.strokeStyle = '#a5652a';
    g.lineWidth = size * 0.014;
    for (let k = -3; k <= 3; k++) {
      g.beginPath();
      g.moveTo(size * 0.15, size * (0.5 + k * 0.11) - size * 0.12);
      g.lineTo(size * 0.85, size * (0.5 + k * 0.11) + size * 0.12);
      g.stroke();
    }
    g.restore();
  }
  return asColor(c);
}

/** Vertical gradient for a drink seen through a glass. Stops run bottom to top. */
export function makeLayered(stops, size = 256) {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = size;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, size, 0, 0);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, 8, size);
  return asColor(c);
}
