// Fixture only. Derive ordinary response groups from two published states.
// No test table, locally assembled proof or reference from here establishes
// external custody. The portable recovery reader never imports this file.
import {Buffer} from 'node:buffer';
import {openFragments} from '../../fragments/store.mjs';
import {need,data,tableWitness} from '../state/trie.mjs';
import {anchor,walk,encode,commitment,limits,rebuild} from './range-reader.mjs';
import {recoverRange,unpack} from './recover.mjs';

const rows=a=>Buffer.concat(a.map(encode));
const ordinary=m=>[...m.values()].map(x=>x[0]);

export function fixture(blocks,receipts,frames){
  const {blocks:chain,batches}=unpack([blocks,receipts],12);
  const prefix=(m,n)=>new Map([...m].filter(([i])=>i<=n));
  const origin=chain.get(1)[0].parentHash.slice(2);
  function project(frame,end,round){
    const [,headers,nodes,accounts]=JSON.parse(frame);
    const roles=accounts.map(row=>row.slice(0,2));
    const settings=limits(String(end),origin,roles),addresses=roles.map(a=>a[0]);
    const root=headers[0][3];
    need(chain.get(end)[0].stateRoot===root,'example height');
    const oracle=openFragments([{nodes,code:[]}]);
    const tables=accounts.map(row=>tableWitness(row[2]));
    function proof(address,keys=[]){
      const {proof:q,exists}=oracle.proofOnly(root,address);
      const table=tables[addresses.indexOf(address)];
      need(exists&&q.storageHash===table.root,'fixture table');
      return {...q,storageProof:keys.map(k=>table.proof(data(k,32)))};
    }
    const held=[encode('0xaa36a7'),rows(ordinary(prefix(chain,end))),
      rows(ordinary(prefix(batches,end))),rows(addresses.map(x=>proof(x)))];
    const pins=anchor(settings,held[1],held[3]),reference=commitment(pins,round);
    const history=recoverRange(held.slice(1,4),pins);
    const answers=[];
    for(let i=1;i<=2;i++){
      const step=walk(history,answers);
      if(step.complete)break;
      need(step.stage===i,'ordered asks');
      for(const q of step.ask){
        const [address,keys,at]=q.params;
        need(at.blockHash===pins.tip&&at.requireCanonical&&q.method==='eth_getProof','pinned state');
        answers.push(proof(address,keys));
      }
    }
    held.push(rows(answers));
    const result=rebuild(held,settings,round,reference);
    return {held,settings,round,reference,seal:encode(result.receipt)};
  }
  const earlier=project(frames[0],11,'1'.repeat(64));
  const later=project(frames[1],12,'2'.repeat(64));
  const tail=later.held.slice();
  tail[1]=encode(chain.get(12)[0]);tail[2]=encode(batches.get(12)[0]);
  return {earlier,later,tail};
}
