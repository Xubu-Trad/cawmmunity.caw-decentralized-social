// Deliver each original painting at its native resolution. No resize pass or
// byte-budget shrink loop. Tested with Ubuntu FFmpeg 4.4.2 and libwebp.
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
function pack(name) {
    const original = resolve(portal, name + '.png');
    const header = readFileSync(original);
    const width = header.readUInt32BE(16), height = header.readUInt32BE(20);
    let bytes = execFileSync('ffmpeg', [
      '-nostdin', '-v', 'error', '-filter_threads', '1', '-i', original,
      '-vf', 'format=yuv420p', '-c:v', 'libwebp', '-quality', '80',
      '-compression_level', '5', '-f', 'webp', 'pipe:1'
    ], {maxBuffer: 4 * 1024 * 1024});
    if (bytes.readUInt16LE(26)!==width || bytes.readUInt16LE(28)!==height) throw Error('Size changed: '+name);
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
}

pack('dream');
for (const name of ['following', 'threads', 'thread', 'compose', 'profile', 'messages',
  'wallet', 'transfer', 'checkpoint', 'watch']) pack('scene-' + name);
for (const name of ['xubu', 'eileen', 'cipher', 'gilgamesh', 'enkidu', 'shiba']) {
  for (const i of [0, 1]) pack('theme-' + name + i);
}
for (const i of [0, 1, 2]) pack('relic' + i);
console.log(check ? 'Verified' : 'Packed', total, 'WebP bytes');
