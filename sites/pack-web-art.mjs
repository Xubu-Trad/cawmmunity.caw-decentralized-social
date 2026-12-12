// Optional: reproduce the portal's WebP fallback from local, full-size PNGs.
// Tested with FFmpeg 4.4.2 on Ubuntu 22.04, using libwebp. The runtime never
// needs FFmpeg or these source files.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const portal = fileURLToPath(new URL('../integration/local-console/registration/', import.meta.url));
const out = resolve(portal, 'web-art');
const check = process.argv[2] === '--check';
if (process.argv.length !== (check ? 3 : 2)) throw Error('Use node sites/pack-web-art.mjs [--check]');
if (!check) mkdirSync(out, {recursive:true});

let total = 0;
function pack(name, sheet) {
  // Preserve both axes in the original ratio (5:6 or 3:1). The portal measures
  // each row in normalized source coordinates, so never crop or pad a sheet.
  const step = sheet ? 10 : 6;
  let width = sheet ? 860 : 1536;
  for (;;) {
    const height = sheet ? width * 6 / 5 : width / 3;
    let bytes = execFileSync('ffmpeg', [
      '-nostdin', '-v', 'error', '-filter_threads', '1', '-i', resolve(portal, name + '.png'),
      '-vf', 'scale=' + width + ':' + height + ':flags=lanczos,format=yuv420p',
      '-c:v', 'libwebp', '-quality', '73', '-compression_level', '6', '-f', 'webp', 'pipe:1'
    ]);
    if (bytes.length > 196000) {
      width = Math.floor(width * Math.sqrt(180000 / bytes.length) / step) * step;
      if (width < 600) throw Error('Oversized artwork: ' + name);
      continue;
    }
    // Non-seekable FFmpeg output leaves the RIFF size unset.
    if (bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP') throw Error('Expected WebP');
    if (bytes.readUInt32LE(bytes.length-4)+12===bytes.length && bytes.readUInt32LE(16)+24===bytes.length) {
      bytes = bytes.subarray(0, -4); // FFmpeg 4.4 can append the size to a pipe.
    }
    if (bytes.readUInt32LE(16)+20!==bytes.length) throw Error('Unexpected WebP layout');
    bytes.writeUInt32LE(bytes.length-8,4);
    const file = resolve(out, name + '.webp');
    if (check) {
      if (!readFileSync(file).equals(bytes)) throw Error('Different artwork for ' + name);
    } else {
      writeFileSync(file, bytes);
    }
    console.log(name, width, height, bytes.length);
    total += bytes.length;
    return;
  }
}

pack('dream', false);
for (const name of ['following', 'threads', 'thread', 'compose', 'profile', 'messages',
  'wallet', 'transfer', 'checkpoint', 'watch']) pack('scene-' + name, false);
for (const name of ['xubu', 'eileen', 'cipher', 'gilgamesh', 'enkidu', 'shiba']) {
  for (const i of [0, 1]) pack('theme-' + name + i, true);
}
for (const i of [0, 1, 2]) pack('relic' + i, true);
console.log(check ? 'Verified' : 'Packed', total, 'WebP bytes');
