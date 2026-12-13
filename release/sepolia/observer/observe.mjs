#!/usr/bin/env node
import {open} from 'node:fs/promises';
import {parseBoundedJson, BOUNDED_JSON_LIMITS} from '../../../public/bounded-json.mjs';
import {observeCheckpoint, readOnlyViews, checkSavedObservation, requireObservedCheckpoint} from './checkpoint.mjs';

async function readRecord(path) {
  const file = await open(path,'r');
  try {
    const {maxBytes} = BOUNDED_JSON_LIMITS;
    const metadata = await file.stat();
    if (!metadata.isFile() || metadata.size>maxBytes) throw new Error('Expected a regular JSON file up to 1 MiB');
    const buffer = Buffer.alloc(metadata.size+1);
    let seen = 0;
    while (seen<buffer.length) {
      const {bytesRead} = await file.read(buffer,seen,buffer.length-seen,null);
      if (!bytesRead) break;
      seen += bytesRead;
    }
    if (seen!==metadata.size) throw new Error('File changed during read');
    return parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(buffer.subarray(0,seen)));
  } finally { await file.close(); }
}

async function main(args) {
  if (args.length===2 && args[0]==='--check') return checkSavedObservation(await readRecord(args[1]));
  if (args[0]!=='--live' || !(args.length===1 || (args.length===3 && args[1]==='--deployment')))
    throw new Error('Use --check saved.json, --live or --live --deployment reviewed.json');
  const views = readOnlyViews();
  if (args.length===1) return observeCheckpoint({views});
  const anchors = await readRecord(args[2]);
  const {verifyDeployment} = await import('./deployment.mjs');
  const observation = await observeCheckpoint({views});
  requireObservedCheckpoint(observation,anchors?.checkpoint);
  const deployment = await verifyDeployment({views,anchors,now:observation.observedAt});
  return {observation,deployment,ancestryAcrossGapsVerified:false,deploymentEnabled:false};
}

try {
  console.log(JSON.stringify(await main(process.argv.slice(2)),null,2));
} catch (error) {
  console.error('No result. ' + error.message);
  process.exitCode = 1;
}
