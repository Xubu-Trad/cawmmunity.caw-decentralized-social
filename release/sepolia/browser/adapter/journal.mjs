// Optional durable replacement for the per-process relay Map. Use a private
// operator directory, one file per deployment and sponsor. Never ship this
// module with a client. Close only after pending submit calls have settled.
import {DatabaseSync} from 'node:sqlite';
import {closeSync,lstatSync,openSync} from 'node:fs';
import {resolve} from 'node:path';
import {getAddress,id,MaxUint256,ZeroAddress,ZeroHash} from 'ethers';

function check(ok,message='Invalid relay journal'){
  if(!ok)throw Error(message);
}
const word=value=>typeof value==='string' && /^0x[0-9a-f]{64}$/.test(value);
function scope({record,from}){
  const wallet=getAddress(record.contracts.FundedWallet.address);
  const payer=getAddress(from);
  check(record.chainId===11155111 && wallet!==ZeroAddress && payer!==ZeroAddress && wallet!==payer &&
    word(record.deploymentDomain) && record.deploymentDomain!==ZeroHash &&
    word(record.keyHash) && record.keyHash!==ZeroHash,'Invalid journal scope');
  return id(JSON.stringify(['caw-relay/1',record.chainId,wallet,payer,record.deploymentDomain,record.keyHash]));
}

const schema=`
  CREATE TABLE identity (
    singleton INTEGER PRIMARY KEY CHECK(singleton=1), scope TEXT NOT NULL
  ) STRICT;
  CREATE TABLE delivery (
    digest TEXT PRIMARY KEY, nonce TEXT NOT NULL, callHash TEXT NOT NULL,
    state TEXT NOT NULL CHECK(state IN ('submitting','ambiguous','submitted','mined','reverted')),
    hash TEXT,
    CHECK ((state IN ('submitting','ambiguous')) = (hash IS NULL))
  ) STRICT;
  CREATE UNIQUE INDEX active_nonce ON delivery(nonce) WHERE state!='reverted';
`;

export function openRelayJournal(file,options){
  const expected=scope(options);
  check(typeof file==='string' && file.length>0 && file!==':memory:');
  const path=resolve(file);
  try{closeSync(openSync(path,'wx',0o600));}
  catch(error){if(error.code!=='EEXIST')throw error;}
  const st=lstatSync(path);
  check(st.isFile() && st.nlink===1,'Use a standalone relay journal');
  const db=new DatabaseSync(path,{timeout:0});
  try{
    // FULL synchronous rollback journal, with an exclusive lock retained
    // between commits. Never share this file across providers or hosts.
    db.exec('PRAGMA trusted_schema=OFF; PRAGMA synchronous=FULL; PRAGMA locking_mode=EXCLUSIVE;');
    check(db.prepare('PRAGMA journal_mode').get().journal_mode==='delete','Unexpected journal mode');
    db.exec('BEGIN EXCLUSIVE');
    if(st.size===0){
      db.exec(schema);
      db.prepare('INSERT INTO identity VALUES(1,?)').run(expected);
    }
    check(db.prepare('SELECT scope FROM identity WHERE singleton=1').get()?.scope===expected,
      'Relay journal scope mismatch');
    // A crash may have occurred on either side of the gas-payer callback.
    // Only a transaction with matching signed input can resolve this state.
    db.exec("UPDATE delivery SET state='ambiguous' WHERE state='submitting'; COMMIT");
    const lookup=db.prepare('SELECT nonce, callHash, state, hash FROM delivery WHERE digest=?');
    const reserve=db.prepare(`INSERT INTO delivery(digest,nonce,callHash,state)
      VALUES(?,?,?,'submitting') ON CONFLICT DO NOTHING`);
    const update=db.prepare(`UPDATE delivery SET state=?,hash=? WHERE digest=?
      AND nonce=? AND callHash=? AND (hash IS NULL OR hash=?)`);
    return Object.freeze({
      assertScope(config){check(scope(config)===expected,'Relay journal scope mismatch');},
      get(key){return word(key)?lookup.get(key):undefined;},
      has(key){return word(key) && lookup.get(key)!==undefined;},
      reserve(key,{nonce,callHash}){
        check(word(key) && word(callHash) && typeof nonce==='string' &&
          /^(0|[1-9][0-9]{0,77})$/.test(nonce) && BigInt(nonce)<=MaxUint256);
        // This insert commits before the sponsor is called. The unique index
        // covers competing signed intents for the same wallet nonce.
        check(reserve.run(key,nonce,callHash).changes===1,'Nonce already reserved');
      },
      set(key,{nonce,callHash,state,hash}){
        check(word(key) && word(callHash) && (state==='ambiguous'?hash===null:word(hash)));
        check(update.run(state,hash,key,nonce,callHash,hash).changes===1,'Unmatched relay journal update');
      },
      close(){db.close();}
    });
  }catch(error){
    db.close();
    throw error;
  }
}
