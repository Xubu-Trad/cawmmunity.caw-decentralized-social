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

// An intact local chain can still have been fabricated. In particular,
// the same pair of frozen answers cannot both agree and disagree. Keep
// previous attempts even when they merit independent local review.
const maxNotes=256;
function retained(dir,rows,read){
  privateDir(dir);
  const freeze=recordPin(rows[4]);
  audit(rows,rows[0].plan,pin(join(dir,'freeze.pin')),'freeze');
  need(same(rows,read(join(dir,'freeze.json'))),'different witness record');
  const pathsHere=readdirSync(dir).filter(x=>x.startsWith('comparison-')).sort();
  need(pathsHere.length<=maxNotes,'too many private notes');
  const results=new Set();
  let last;
  let previous=digest('private comparison freeze/1',freeze);
  for(const [i,name] of pathsHere.entries()){
    need(name===key(i+1),'private note sequence');
    const note=read(join(dir,name));
    fields(note,'attempt previous outcome');
    need(note.attempt===i+1&&note.previous===previous&&kinds.includes(note.outcome),'private note changed');
    last=note.outcome;
    results.add(last);
    previous=tip(note);
  }
  return {count:pathsHere.length,previous,results,last};
}

function caution(count,results){
  return (results.has('matching-openings')&&results.has('different-results'))||count>=maxNotes-7;
}

// Optional offline re-read, with no writer active. Do not trust local pins
// as outside evidence. Check both files of a completed record, or neither.
// A successful review of notes alone never counts as a comparison.
export function reviewAttempts(dir,plan,pins,read,warn){
  need(pins.length===1||pins.length===2,'outside pins');
  for(const file of pins){
    const parent=dirname(file);
    privateDir(parent);
    need(parent!==dir&&!parent.startsWith(dir+'/'),'retain outside this directory');
  }
  function snapshot(){
    const rows=audit(read(join(dir,'freeze.json')),plan,pin(pins[0]),'freeze');
    const {count,results,previous,last}=retained(dir,rows,read);
    const log=join(dir,'compare.json'),mark=join(dir,'compare.pin');
    const complete=pins.length===2;
    need(exists(log)===complete&&exists(mark)===complete,'final record or pin missing');
    let checked=null;
    if(complete){
      checked=pin(pins[1]);
      need(checked===pin(mark),'different retained comparison');
      const all=audit(read(log),plan,checked,'compare');
      need(same(rows,all.slice(0,5)),'different freeze');
      // A contradictory local history cannot replace or veto a valid
      // pinned comparison. Missing final notes also merit local review.
      results.add('matching-openings');
    }
    return {count,previous,checked,flag:caution(count,results)||(complete&&last!=='matching-openings')};
  }
  const result=snapshot();
  need(same(result,snapshot()),'changed review material');
  if(result.flag)warn();
  return result.checked?'review-log':'review-notes';
}

export function retainAttempt(dir,rows,paths,read,warn=()=>{}){
  need(!exists(join(dir,'compare.json'))&&!exists(join(dir,'compare.pin')),'comparison already recorded');
  need(paths.length===2,'both opening paths');
  const {count,previous,results}=retained(dir,rows,read);
  if(count===maxNotes)warn();
  need(count<maxNotes,'stop at the private note limit');
  const openings=paths.map(path=>submission(path,read));
  const outcome=openingStatus(rows,openings);
  const attempt=count+1;
  const note={attempt,previous,outcome};
  const dest=join(dir,key(attempt));
  put(dest,encode(note));
  need(same(note,read(dest)),'private note write');
  results.add(outcome);
  // Never name an actor, print a note, or treat a local warning as proof.
  // Leave room for a controlled stop before the hard write limit.
  if(caution(attempt,results))warn();
  // Even a positive note still has to pass the original time, chain,
  // commitment, equality and write-once checks in the normal stage.
  need(outcome==='matching-openings','incomplete private comparison');
  return openings;
}
