// Optional acquisition on the observer's already synchronized local Sepolia
// pair. Read the current public finalized head, never an account or name.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {isAbsolute} from 'node:path';
import {tree} from '../../beacon/header.mjs';
import {local,plan} from './advance-source.mjs';
import {localReader,material} from './advance-fetch.mjs';
import {forRoots} from './advance-held.mjs';
import {reference} from './holder-window.mjs';
import {reopen} from './outside-ledger.mjs';
import {open,clock,store,stamp} from './collect.mjs';
import {bytes,fingerprint} from './parent-line.mjs';

export function target(peer,book,head,began){
  const {all}=reopen(book,began),e=book.entry.error;
  const last=all.at(-1),start=all.find(x=>x.slot===last?.slot-64);
  assert(start&&all.length>=4&&peer.finalized<all[0].slot&&last.at+2*e<began&&
    began+e<stamp(last.slot)+1800&&began+e<stamp(peer.slot)+86400,'receipt or age');
  const p=plan(peer,head,began);
  assert(p.slot===start.slot&&p.finalized===last.slot,'wrong finalized execution boundary');
  return {...p,root:start.root,signedRoot:last.root,state:last.state};
}

export function extract(peer,p,next){
  const {frame,transitions,start}=next;
  const h=frame.tip.data.finalized_header.beacon;
  assert(tree(start.data.header.beacon)===p.root&&tree(h)===p.signedRoot&&
    h.state_root===p.state&&frame.execution.hash===p.hash&&Number(h.slot)===p.finalized,
    'client differs from earlier outside readback');
  return {frame,transitions:forRoots(peer,p,transitions).before};
}

export async function readHead(rpc){
  assert.equal(await rpc('eth_chainId',[]),'0xaa36a7','Sepolia');
  assert.equal(await rpc('eth_syncing',[]),false,'execution node is syncing');
  const {transactions,withdrawals,uncles,size,totalDifficulty,...head}=
    await rpc('eth_getBlockByNumber',['finalized',false]);
  return head;
}

export async function fetchLocal(args){
  const [file,pin,ledger,held,el,cl,path]=args;
  assert(args.length===7&&[file,ledger,path].every(x=>isAbsolute(x))&&
    new Set([file,ledger,path]).size===3&&pin!==held&&el!==cl,'private paths and separate loopback ports');
  const peer=reference(open(file,pin,1024)),book=open(ledger,held,65536);
  assert(fingerprint(bytes(peer))===pin&&fingerprint(bytes(book))===held,'different encoding');
  const get=localReader(cl),client=local(el),began=clock();
  try{
    const head=await readHead(client.rpc),p=target(peer,book,head,began);
    const result=extract(peer,p,await material(peer,p,head,get));
    assert.deepEqual(await readHead(client.rpc),head,'execution head moved');
    const at=clock(),e=book.entry.error,raw=bytes(result);
    assert(at-began<=90&&result.frame.at>=began&&result.frame.at<=at&&
      at+e<stamp(p.finalized)+1800&&at+e<stamp(peer.slot)+86400&&raw.length<=1048576,
      'late or oversized update');
    return {scope:'UNVERIFIED_OBSERVATION_ONLY',sha256:store(path,raw),
      slot:p.finalized,recorded:at,accountRequests:0,signingEnabled:false,release:false};
  }finally{client.close()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  fetchLocal(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Keep the original observation. Do not replace the target with a newer head.');
    process.exitCode=2;
  });
}
