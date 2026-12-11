#!/usr/bin/env node
/**
 * make-sfx: the ambience loop and the five one-shot cues.
 *
 * Source: assets-source/sfx/<name>.wav (or .mp3, .aiff, .flac). Output: public/sfx/<name>.mp3,
 * trimmed of silence and brought to one loudness.
 * When a file is missing it synthesises a labelled stand-in from filtered noise, so the
 * sound system can be heard working. Replace every stand-in before launch.
 */
import fs from 'node:fs';
import { exists, ffmpeg, fileStamp, mb, need, pub, readManifest, src, stamp, writeManifest } from './lib.mjs';

const N = (color, d, amp = 0.6) => `anoisesrc=color=${color}:duration=${d}:amplitude=${amp}:seed=7`;
// Synthetic stand-ins: [lavfi inputs], filter graph ending in [out].
const SYNTH = {
  ambience: {
    inputs: [N('brown', 20, 0.9), N('pink', 20, 0.25)],
    graph: '[0:a]lowpass=f=420,volume=0.5[a];[1:a]highpass=f=1800,lowpass=f=6000,volume=0.05,tremolo=f=0.3:d=0.6[b];[a][b]amix=inputs=2:normalize=0,afade=t=in:d=0.05,afade=t=out:st=19.9:d=0.1[out]',
  },
  'beans-fall': {
    inputs: [N('pink', 1.6, 0.9)],
    graph: '[0:a]highpass=f=1400,lowpass=f=6500,tremolo=f=23:d=0.95,afade=t=in:d=0.03,afade=t=out:st=0.5:d=1.1,volume=0.8[out]',
  },
  roast: {
    inputs: [N('brown', 3, 0.9), N('white', 3, 0.5)],
    graph: '[0:a]lowpass=f=170,volume=0.9[a];[1:a]highpass=f=3200,tremolo=f=9:d=1,volume=0.07[b];[a][b]amix=inputs=2:normalize=0,afade=t=in:d=0.4,afade=t=out:st=1.8:d=1.2[out]',
  },
  extraction: {
    inputs: [N('pink', 3.2, 0.8), 'sine=frequency=98:duration=3.2'],
    graph: '[0:a]highpass=f=350,lowpass=f=2600,volume=0.35[a];[1:a]volume=0.12[b];[a][b]amix=inputs=2:normalize=0,afade=t=in:d=0.35,afade=t=out:st=2.2:d=1.0[out]',
  },
  'milk-pour': {
    inputs: [N('white', 2.2, 0.7)],
    graph: '[0:a]highpass=f=1900,lowpass=f=7000,volume=0.22,afade=t=in:d=0.25,afade=t=out:st=1.2:d=1.0[out]',
  },
  'cup-on-wood': {
    inputs: ['sine=frequency=168:duration=0.4', N('brown', 0.4, 0.9)],
    graph: '[0:a]afade=t=out:st=0.01:d=0.3,volume=0.9[a];[1:a]lowpass=f=900,afade=t=out:st=0:d=0.06,volume=0.8[b];[a][b]amix=inputs=2:normalize=0[out]',
  },
};
const EXTENSIONS = ['wav', 'aif', 'aiff', 'flac', 'mp3', 'm4a', 'ogg'];

need('ffmpeg');
const manifest = readManifest();
fs.mkdirSync(pub('sfx'), { recursive: true });
console.log('make-sfx');
const noSynth = process.argv.includes('--no-standins');

for (const [name, synth] of Object.entries(SYNTH)) {
  const source = EXTENSIONS.map((ext) => src('sfx', `${name}.${ext}`)).find(exists);
  const out = pub('sfx', `${name}.mp3`);
  const loop = name === 'ambience';
  const encode = ['-ac', loop ? '2' : '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', loop ? '112k' : '96k'];
  if (source) {
    const tidy = loop
      ? 'loudnorm=I=-24:TP=-3:LRA=7'
      : 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,loudnorm=I=-18:TP=-2';
    ffmpeg(['-i', source, '-af', tidy, ...encode, out]);
    manifest.sfx[name] = { file: `sfx/${name}.mp3`, placeholder: false, v: stamp(fileStamp(source)) };
  } else if (!noSynth) {
    const inputs = synth.inputs.flatMap((i) => ['-f', 'lavfi', '-i', i]);
    ffmpeg([...inputs, '-filter_complex', synth.graph, '-map', '[out]', ...encode, out]);
    manifest.sfx[name] = { file: `sfx/${name}.mp3`, placeholder: true, v: stamp('synth-1', name) };
  } else {
    fs.rmSync(out, { force: true });
    delete manifest.sfx[name];
    console.log(`- ${name}: missing`);
    continue;
  }
  console.log(`- ${name}: ${manifest.sfx[name].placeholder ? 'synthesised stand-in' : 'from source'}, ${mb(fs.statSync(out).size)}`);
}
writeManifest(manifest);
