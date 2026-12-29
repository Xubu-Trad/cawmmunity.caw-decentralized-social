// Offline-only adapter. The earlier receipt and the new outside pins must
// be independently held before use. No selector input or network adapter.
import {join,dirname,resolve} from 'node:path';
import {networkInterfaces} from 'node:os';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {openParts,names,bytes,put,privateDir,encode,settings,pin,one} from './range-reader.mjs';
import {splice,reopen} from './splice.mjs';

export function run(args){
  const [op,low,high,parent,roles,oldRound,oldRef,oldArchive,oldSeal,newRound,newRef,
    extra,received,expected,out,...rest]=args;
  need((op==='record'&&args.length===13||op==='restore'&&args.length===15)&&!rest.length,
    'exact arguments');
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal),
    'disconnect first');
  const snapshot=()=>[settings(low,parent,roles),settings(high,parent,roles),
    pin(oldRound),pin(oldRef),pin(newRound),pin(newRef)];
  const chosen=snapshot();
  const [from,to,a,b,c,d]=chosen;
  const old={held:openParts(oldArchive),settings:from,round:a,reference:b,seal:one(oldSeal,1024)};
  const next={settings:to,round:c,reference:d};
  const tail=openParts(extra);
  const confirm=()=>{
    need(encode(snapshot()).equals(encode(chosen))&&old.seal.equals(one(oldSeal,1024)),'inputs changed');
    for(const [path,data] of [[oldArchive,old.held],[extra,tail]]){
      need(openParts(path).every((x,i)=>x.equals(data[i])),'changed buffers');
    }
  };
  if(op==='record'){
    const trial=splice(old,next,tail);
    confirm();
    need(resolve(received)===received&&dirname(received)!==oldArchive&&dirname(received)!==extra,
      'keep the receipt separate');
    put(received,encode(trial.receipt));
    return {...trial.report,phase:'PRE_CUTOFF_RECORD_ONLY'};
  }
  const retained=one(received,2048),outside=pin(expected);
  need(bytes(retained)===outside,'earlier receipt pin mismatch');
  const result=reopen(old,next,tail,retained);
  confirm();
  need(pin(expected)===outside&&one(received,2048).equals(retained),'changed receipt');
  need(resolve(out)===out&&dirname(out)!==oldArchive&&dirname(out)!==extra,'output location');
  privateDir(dirname(out));
  // Never replace existing files. The receipt is deliberately last.
  // A partially written directory is unusable. Retry in a fresh location.
  mkdirSync(out,{mode:0o700});
  const dir=join(out,'ordinary');
  mkdirSync(dir,{mode:0o700});
  for(const [i,k] of names.entries())put(join(dir,k),result.parts[i]);
  need(openParts(dir).every((b,i)=>b.equals(result.parts[i])),'output readback');
  put(join(out,'receipt'),encode(result.receipt.after));
  return {...result.report,phase:'REOPENED_FOR_PRIVATE_READING'};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  try{privateResult(run(process.argv.slice(2)))}catch{
    console.error('INCOMPLETE. Check the two archives, private receipt, outside references and unused output path.');
    process.exitCode=2;
  }
}
