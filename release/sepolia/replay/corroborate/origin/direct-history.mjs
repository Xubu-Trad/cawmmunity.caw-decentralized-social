import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {networkInterfaces} from 'node:os';
import {encode} from './collect.mjs';
import {decode} from '../../independent/anchor.mjs';

// Require the caller's already verified point. Never trust a root or a
// slot in the packet merely because it was supplied with a valid proof.
export function gethRows(packet,signed){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const {slot,root}=signed;
  const input=encode({signed:{slot,root},tip:packet.update.data.finalized_header,
    previous:packet.preceding.data.header.message,execution:packet.execution,proof:packet.proof});
  assert(input.length<1048576);
  return decode(execFileSync('go',['run','-mod=readonly',
    fileURLToPath(new URL('../lineage.go',import.meta.url)),'--checkpoint-history'],{
    cwd:fileURLToPath(new URL('../../geth/',import.meta.url)),input,timeout:90000,
    killSignal:'SIGKILL',stdio:['pipe','pipe','pipe'],maxBuffer:4096,
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
}

export function sameHistory(early,later,one,two){
  assert.deepEqual(later.changes,early.changes);
  assert(later.end.height>early.end.height&&later.anchors.length===4);
  assert(later.anchors.some(a=>a.slot===early.end.slot&&a.root===early.end.root));
  for(const packet of [one,two]){
    assert.deepEqual(gethRows(packet,later.end),later.anchors,'history readers disagree');
  }
}
