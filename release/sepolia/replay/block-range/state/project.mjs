// Archive-side test projection. This separate file is never imported by
// account.mjs. An actual archive can supply ordinary eth_getProof records.
import {openFragments} from '../../fragments/store.mjs';
import {path,tableWitness,need,chain,data,hash,rlp,tuple} from './trie.mjs';
import {accountsAt,holding} from './read.mjs';

const encode=v=>Buffer.from(JSON.stringify(v)+'\n');

// Observe just the scalar slots needed by the accounting equations. Do not
// share the collected paths publicly. They can identify the selected names.
export function project(frame,pins,names){
  need(Array.isArray(names)&&names.length>0&&names.length<=12,'selections');
  return form(frame,pins,names);
}

// Local test double for the proof source. No selected name goes to this
// side. A lookup key can still identify a name through a dictionary guess.
export function answer(frame,{point,end,tip,binding},queries){
  need(Array.isArray(queries)&&queries.length>0&&queries.length<=16,'query count');
  return form(frame,{point,end,tip,binding},null,queries);
}
function form(frame,pins,names,queries){
  const packet=JSON.parse(frame);
  need(packet.length===5&&packet[0]==='caw/local-storage/1','frame');
  const [,headers,nodes,accounts]=packet,roles=accounts.map(row=>row.slice(0,2));
  const root=chain(headers,pins.point,pins.end,pins.tip);
  const getters=accountsAt(root,nodes,accounts,pins.binding);
  const paths=openFragments([{nodes,code:[]}]);
  const needed=roles.map(()=>new Map());
  const record=getters.map((get,i)=>slot=>{
    needed[i].set(slot.toString('hex'),slot);
    return get(slot);
  });
  if(names)for(const name of names)holding(record,roles,name);
  else{
    const digest=hash(rlp(headers[0].map(x=>data(x))));
    for(const q of queries){
      need(q?.jsonrpc==='2.0'&&q.method==='eth_getProof'&&tuple(q.params,3),'query');
      const [address,keys,selector]=q.params;
      need(selector?.blockHash===digest&&selector.requireCanonical===true&&
        Object.keys(selector).length===2,'query pin');
      const index=roles.findIndex(([addr])=>address===addr);
      need(index!==-1&&Array.isArray(keys)&&keys.length>0&&keys.length<=16,'role keys');
      for(const key of keys)record[index](data(key,32));
    }
  }
  const responses=[];
  let total=0,retainedZero=0;
  for(const [i,[address]] of roles.entries()){
    const archive=tableWitness(accounts[i][2]);
    const {proof:account,exists}=paths.proofOnly(root,address);
    need(exists&&archive.root===account.storageHash,'projector source');
    const slots=[...needed[i].values()];
    total+=slots.length;
    const zeros=new Set(accounts[i][2].filter(e=>e[1]==='0x0').map(e=>e[0]));
    for(let j=0;j<slots.length;j+=16){
      const storageProof=[];
      for(const key of slots.slice(j,j+16)){
        const entry=archive.proof(key);
        if(zeros.has(path(key))){
          retainedZero++;
          responses.push(['local-zero-v1',address,entry.key,entry.proof]);
        }else storageProof.push(entry);
      }
      responses.push({...account,storageProof});
    }
  }
  return {roles,responses,raw:Buffer.concat(responses.map(encode)),total,retainedZero};
}
