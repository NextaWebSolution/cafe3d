import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');
export const src = (...p) => path.join(root, 'assets-source', ...p);
export const pub = (...p) => path.join(root, 'public', ...p);
export const manifestPath = path.join(root, 'src', 'data', 'assets.manifest.json');

export function readManifest() {
  const empty = { version: '0', sequences: {}, loops: {}, products: {}, models: {}, tex: {}, sfx: {}, hdri: null, logo: null, map: null, posters: {} };
  try {
    return { ...empty, ...JSON.parse(fs.readFileSync(manifestPath, 'utf8')) };
  } catch {
    return empty;
  }
}

export function writeManifest(manifest) {
  manifest.version = new Date().toISOString();
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
}

export function need(tool) {
  const r = spawnSync(tool, ['-version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    console.error(`\n${tool} was not found. Install ffmpeg (which includes ffprobe) and run this script again.\n`);
    process.exit(1);
  }
}

export function ffmpeg(args, { quiet = true } = {}) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', quiet ? 'error' : 'info', '-y', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg failed:\n${(r.stderr || '').slice(-1500)}`);
  return r;
}

export function probe(file) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,duration,r_frame_rate:format=duration', '-of', 'json', file],
    { encoding: 'utf8' }
  );
  if (r.status !== 0) throw new Error(`ffprobe failed for ${file}`);
  const data = JSON.parse(r.stdout);
  const s = data.streams[0] || {};
  return { width: s.width, height: s.height, duration: parseFloat(s.duration || (data.format && data.format.duration) || '0') };
}

export function exists(file) {
  try {
    return fs.statSync(file).size > 0;
  } catch {
    return false;
  }
}

export function dirBytes(dir, ext) {
  let total = 0;
  for (const f of fs.readdirSync(dir)) if (!ext || f.endsWith(ext)) total += fs.statSync(path.join(dir, f)).size;
  return total;
}

export function stamp(...parts) {
  return crypto.createHash('sha1').update(parts.map(String).join('|')).digest('hex').slice(0, 8);
}

export function fileStamp(file) {
  const s = fs.statSync(file);
  return `${s.size}-${Math.round(s.mtimeMs)}`;
}

export function readSidecar(file) {
  const json = file.replace(/\.[^.]+$/, '.json');
  try {
    return JSON.parse(fs.readFileSync(json, 'utf8'));
  } catch {
    return {};
  }
}

export const mb = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;

/** One shared colour grade, applied to every clip and still so the film reads as one piece. */
export const GRADE = 'eq=contrast=1.07:saturation=0.9:gamma=0.97,colorbalance=rs=0.035:bs=-0.04:rm=0.02:bm=-0.025:rh=0.015:bh=-0.03';
/** Stand-in photos were not lit for this film. They are pulled down toward low-key before the shared grade. */
export const STANDIN_PREGRADE = 'eq=brightness=-0.13:contrast=1.2:saturation=0.8,vignette=angle=PI/3.4';
