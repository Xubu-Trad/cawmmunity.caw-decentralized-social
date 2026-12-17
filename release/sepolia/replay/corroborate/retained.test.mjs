import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {retainedWindows} from './window.mjs';

const dir=fileURLToPath(new URL('./reference-window/current/',import.meta.url));
const first='1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b';
const second='916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f';
const request=['verify','offline','offline','start','pin1','next','pin2',dir,'pin3',first,dir,'pin4',first];

test('cannot initiate a network acquisition during recovery',async()=>{
  await assert.rejects(retainedWindows(['--online',...request.slice(1)]),/offline verification only/);
});
test('a complete prefix alone cannot stand for two retained proofs',async()=>{
  await assert.rejects(retainedWindows(request.slice(0,-3)),/consecutive proof triples/);
});
test('repeated state fingerprint',async()=>{
  await assert.rejects(retainedWindows(request),/distinct proof fingerprint/);
});
test('crossed proof files',async()=>{
  const crossed=request.slice(); crossed[9]=second;
  await assert.rejects(retainedWindows(crossed),/outside storage fingerprint/);
});
