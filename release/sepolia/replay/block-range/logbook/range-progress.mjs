// Local witness notes only. The original compare stage remains the sole
// successful comparison record. Timing, identity and custody are not inferred.
import {lstatSync,readdirSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {need} from '../state/trie.mjs';
import {digest} from './custody-visit.mjs';
import {recordPin,openingStatus,fields,same,audit} from './range-pair.mjs';
import {encode,put,pin,privateDir} from './range-reader.mjs';

const kinds=['opening-unavailable','invalid-opening','unavailable-and-invalid',
  'different-results','matching-openings'];
const key=i=>'comparison-'+String(i).padStart(4,'0')+'.json';
const tip=row=>digest('private comparison attempt/1',row);
const exists=p=>lstatSync(p,{throwIfNoEntry:false})!==undefined;

// Distinguish a missing leaf under a verified parent from corruption,
// inaccessible paths, a symlink, a parser failure, or an invalid opening.
function submission(path,read){
  try{
    privateDir(dirname(path));
    if(!exists(path))return undefined;
    return read(path)??null;
  }catch{return null}
}

export function retainAttempt(dir,rows,paths,read){
  privateDir(dir);
  const freeze=recordPin(rows[4]);
  audit(rows,rows[0].plan,pin(join(dir,'freeze.pin')),'freeze');
  need(same(rows,read(join(dir,'freeze.json'))),'different witness record');
  need(!exists(join(dir,'compare.json'))&&!exists(join(dir,'compare.pin')),'comparison already recorded');
  need(paths.length===2,'both opening paths');
  const pathsHere=readdirSync(dir).filter(x=>x.startsWith('comparison-')).sort();
  need(pathsHere.length<256,'stop at the private note limit');
  let previous=digest('private comparison freeze/1',freeze);
  for(const [i,name] of pathsHere.entries()){
    need(name===key(i+1),'private note sequence');
    const note=read(join(dir,name));
    fields(note,'attempt previous outcome');
    need(note.attempt===i+1&&note.previous===previous&&kinds.includes(note.outcome),'private note changed');
    previous=tip(note);
  }
  const openings=paths.map(path=>submission(path,read));
  const outcome=openingStatus(rows,openings);
  const attempt=pathsHere.length+1;
  const note={attempt,previous,outcome};
  const dest=join(dir,key(attempt));
  put(dest,encode(note));
  need(same(note,read(dest)),'private note write');
  // Even a positive note still has to pass the original time, chain,
  // commitment, equality and write-once checks in the normal stage.
  need(outcome==='matching-openings','incomplete private comparison');
  return openings;
}
