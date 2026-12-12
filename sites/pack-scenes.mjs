// Optional artwork refresh, separate from the dependency-free site build.
// Use the original local portal PNGs and FFmpeg 4.4.2 (Ubuntu 22.04, libwebp).
// The website itself needs only the eight committed WebP sheets.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const portal = resolve(root, '../integration/local-console/registration');
const check = process.argv[2] === '--check';
if (process.argv.length !== (check ? 3 : 2)) throw Error('Use node sites/pack-scenes.mjs [--check]');
let total = 0;
function stack(id, names, width) {
  const input = names.flatMap(name => ['-i', resolve(portal, name + '.png')]);
  const layout = 'vstack=inputs=' + names.length + ',scale=' + width + ':-2:flags=lanczos,format=yuv420p';
  let bytes = execFileSync('ffmpeg', [
    '-nostdin', '-v', 'error', '-filter_complex_threads', '1', ...input, '-filter_complex', layout,
    '-c:v', 'libwebp', '-quality', '56', '-compression_level', '6', '-f', 'webp', 'pipe:1'
  ]);
  // Non-seekable FFmpeg output leaves the RIFF size unset.
  if (bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP') throw Error('Expected WebP');
  if (bytes.readUInt32LE(bytes.length-4)+12===bytes.length && bytes.readUInt32LE(16)+24===bytes.length) {
    bytes = bytes.subarray(0, -4); // FFmpeg 4.4 can append the size to a pipe.
  }
  if (bytes.readUInt32LE(16)+20!==bytes.length) throw Error('Unexpected WebP layout');
  bytes.writeUInt32LE(bytes.length-8,4);
  const file = resolve(root, 'scene-' + id + '.webp');
  if (check) {
    if (!readFileSync(file).equals(bytes)) throw Error('Different artwork for ' + id);
  } else {
    writeFileSync(file, bytes);
  }
  total += bytes.length;
  console.log(id, bytes.length);
}

// Row order is shared with scenes.js. The default feed uses tech-dream.webp.
stack('dream', ['following', 'threads', 'thread', 'compose', 'profile', 'messages',
  'wallet', 'transfer', 'checkpoint', 'watch'].map(id => 'scene-' + id), 672);
for (const theme of ['xubu', 'eileen', 'cipher', 'gilgamesh', 'enkidu', 'shiba']) {
  stack(theme, [0, 1].map(i => 'theme-' + theme + i), 640);
}
stack('relic', ['relic0', 'relic1', 'relic2'], 592);
console.log(check ? 'Verified' : 'Packed', total, 'WebP bytes');
