import {DatabaseSync} from 'node:sqlite';
import {openSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {startCommittee} from './finality.mjs';
import {verifyWitnesses} from './witnesses.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
const encode=value=>{
  const body=JSON.stringify(value);
  parseBoundedJson(body);
  return [body,sha(body)];
};
function decode(row) {
  if(!row || sha(row.body)!==row.digest) throw Error('Damaged checkpoint record');
  return parseBoundedJson(row.body);
}
function transaction(db,fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    fn();
    db.exec('COMMIT');
  } catch(e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
function restore(root,anchor,now) {
  const {bootstrap,witnesses,slot,child,at}=anchor;
  if(at>now) throw Error('Anchor time ahead of clock');
  verifyWitnesses(root,slot,child,witnesses,at);
  const committee=startCommittee(root,bootstrap);
  if(committee.base!==slot) throw Error('Wrong anchor slot');
  return committee;
}
export function initialize(path,root,anchor) {
  restore(root,anchor,anchor.at);
  const record=encode(anchor);
  closeSync(openSync(path,'wx',0o600));
  const db=new DatabaseSync(path);
  try {
    db.exec('PRAGMA synchronous=FULL');
    transaction(db,()=>{
      db.exec(`CREATE TABLE evidence(id INTEGER PRIMARY KEY,body TEXT NOT NULL,digest TEXT NOT NULL) STRICT;
        CREATE TABLE state(id INTEGER PRIMARY KEY CHECK(id=1),generation INTEGER NOT NULL) STRICT;
        INSERT INTO state VALUES(1,0)`);
      db.prepare('INSERT INTO evidence VALUES(-1,?,?)').run(...record);
    });
  } finally { db.close(); }
}

// -1 holds the initial evidence, 0 the last tip, positive IDs the outgoing
// period. Only the tip is overwritten. A stale writer cannot undo a newer tip.
export function openStore(path,root,now) {
  closeSync(openSync(path,'r+'));
  const db=new DatabaseSync(path);
  const close=()=>db.close();
  let current,tip=null,generation,lastTime;
  try {
    db.exec('PRAGMA synchronous=FULL; PRAGMA trusted_schema=OFF');
    const version=()=>db.prepare('SELECT generation FROM state WHERE id=1').get().generation;
    transaction(db,()=>{
      generation=version();
      const get=db.prepare('SELECT * FROM evidence WHERE id=?');
      const anchor=decode(get.get(-1));
      current=restore(root,anchor,now);
      lastTime=anchor.at;
      for(const row of db.prepare('SELECT * FROM evidence WHERE id>0 ORDER BY id').iterate()) {
        if(row.id!==current.period) throw Error('Committee gap');
        current=current.advance(decode(row),now).next;
      }
      const saved=get.get(0);
      if(generation===0 && !saved && current.period===Math.floor(anchor.slot/8192)) return;
      const {update,execution,at,revision}=decode(saved);
      if(revision!==generation || at>now || at<lastTime) throw Error('Checkpoint revision or clock mismatch');
      tip=Object.freeze(current.verify(update,execution,at));
      lastTime=at;
    });
    return {
      close,
      get tip(){return tip;},
      get period(){return current.period;},
      get generation(){return generation;},
      accept({transitions,update,execution},at) {
        if(at<lastTime) throw Error('Clock moved backwards');
        let candidate=current;
        const additions=[];
        for(const step of transitions) {
          const {next,rotation}=candidate.advance(step,at);
          if(tip && rotation.finalizedSlot===tip.finalizedSlot && rotation.finalizedRoot!==tip.finalizedBeaconRoot)
            throw Error('Conflicting transition');
          additions.push([candidate.period,...encode(step)]);
          candidate=next;
        }
        const report=Object.freeze(candidate.verify(update,execution,at));
        const same=tip && report.finalizedSlot===tip.finalizedSlot;
        if(tip && (report.finalizedSlot<tip.finalizedSlot || report.executionBlock<tip.executionBlock ||
          (same && report.finalizedBeaconRoot!==tip.finalizedBeaconRoot) ||
          (report.executionBlock===tip.executionBlock && report.executionHash!==tip.executionHash)))
          throw Error('Rollback or conflicting finality');
        transaction(db,()=>{
          if(version()!==generation) throw Error('Concurrent writer, reopen store');
          if(same) return;
          for(const values of additions) db.prepare('INSERT INTO evidence VALUES(?,?,?)').run(...values);
          db.prepare('INSERT OR REPLACE INTO evidence VALUES(0,?,?)').run(...encode({at,revision:generation+1,update,execution}));
          db.exec('UPDATE state SET generation=generation+1 WHERE id=1');
        });
        if(!same) {
          current=candidate;
          tip=report;
          lastTime=at;
          generation++;
        }
        return {status:same?'unchanged':'advanced',generation,period:current.period,rotations:additions.length,...report};
      }
    };
  } catch(e) { close(); throw e; }
}
