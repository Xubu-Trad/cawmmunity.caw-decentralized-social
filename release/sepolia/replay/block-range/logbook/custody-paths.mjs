// Verify ordinary proof replies for the entire receipt book, with no
// selected username. A historic retained-zero exercise is an explicit,
// incompatible policy. Never retry an ordinary failure as a local trial.
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {verifiedPaths} from '../state/account.mjs';
import {inventoryRequests} from '../state/plan.mjs';
import {trialRound} from '../state/trial-rpc.mjs';
import {holdingById} from '../state/read.mjs';
import {mapping,word,data,need} from '../state/trie.mjs';

const schema='caw/held-proof-set/1';
const line=x=>Buffer.from(JSON.stringify(x)+'\n');
const lines=rows=>Buffer.concat(rows.map(line));
const slot=b=>'0x'+b.toString('hex');
const pos=id=>BigInt(slot(mapping(data(id,32),12n)));
const exact=(o,fields)=>need(o&&typeof o==='object'&&!Array.isArray(o)&&
  Object.keys(o).length===fields.length&&fields.every(k=>Object.hasOwn(o,k)),'unexpected fields');
const key=k=>{
  need(typeof k==='string'&&/^0x(?:[0-9a-f]{64}|0|[1-9a-f][0-9a-f]{0,62})$/.test(k),'slot encoding');
  return '0x'+k.slice(2).padStart(64,'0');
};
const limit=1024*1024;

function context(history,point,policy){
  const {end,tip,binding,pairs:roles}=history;
  need((end===12&&[11,12].includes(point)||end===170&&[97,170].includes(point))&&
    (policy==='paths'||policy==='legacy-zero'&&end===170),'explicit evidence profile');
  const view=history.views.get(point);
  need(view?.records.size===2&&view.holders.size<=16&&view.posts<=3&&roles?.length===4,'bounded point');
  const headers=[lines(history.headers.slice(point-1).map(row=>['header',row]))];
  return {point,policy,roles,headers,view,pins:{point,end,tip,binding},localTrial:policy==='legacy-zero'};
}

// Include the supply, all holders in the verified book, total post count,
// active stake count and all three storage words of every publication.
// Only then ask for reward branches determined by proven indices/depth.
function requests(ctx,parts){
  const {view,roles,headers,pins,localTrial}=ctx;
  const base=inventoryRequests(headers,roles,parts,pins,view.records,{localTrial});
  if(parts.length)return base;
  const sets=new Map(roles.map(([role])=>[role,new Set()]));
  for(const {params:[role,keys]} of base)for(const k of keys)sets.get(role).add(k);
  const asset=sets.get(roles[0][0]),pool=sets.get(roles[2][0]);
  asset.add(slot(word(2n)));
  for(const addr of view.holders.keys())asset.add(slot(mapping(word(BigInt(addr)),0n)));
  pool.add(slot(word(7n)));pool.add(slot(word(11n)));
  for(const record of view.records.values())for(const p of record.posts??[]){
    const n=pos(p.ID);
    for(const i of [0n,1n,2n])pool.add(slot(word(n+i)));
  }
  const out=[];
  for(const [addr,set] of sets){
    const keys=[...set].sort();
    for(let i=0;i<keys.length;i+=16)out.push({jsonrpc:'2.0',id:1+out.length,method:'eth_getProof',
      params:[addr,keys.slice(i,i+16),{blockHash:view.head,requireCanonical:true}]});
  }
  need(out.length>=4&&out.length<=16,'request budget');
  return out;
}

function absorb(ctx,ask,responses){
  need(Array.isArray(responses)&&ask.length&&ask.length===responses.length,'missing reply');
  for(const [i,proof] of responses.entries()){
    const [address,keys]=ask[i].params;
    exact(proof,['address','nonce','balance','storageHash','codeHash','accountProof','storageProof']);
    need(proof.address===address&&Array.isArray(proof.storageProof)&&
      proof.storageProof.length===keys.length&&line(proof).length<=192*1024,'account or count');
    const remain=new Set(keys);
    for(const entry of proof.storageProof){
      exact(entry,['key','value','proof']);
      need(remain.delete(key(entry.key)),'unexpected or duplicate key');
    }
    need(!remain.size,'missing slot');
  }
  if(!ctx.localTrial)return lines(responses);
  return trialRound(ctx.headers,ctx.roles,ctx.pins,lines(ask),
    lines(responses.map((result,i)=>({jsonrpc:'2.0',id:ask[i].id,result}))));
}

function compare(ctx,parts){
  const {view,roles,headers,pins,localTrial,point}=ctx;
  const {access,count,zeros}=verifiedPaths(headers,roles,parts,pins,localTrial);
  return matchView(view,roles,point,{access,count,zeros});
}

export function matchView(view,roles,point,{access,count,zeros}){
  const [asset,,pool]=access;
  need(asset(word(2n))===BigInt(view.issued)&&pool(word(7n))===BigInt(view.active)&&
    pool(word(11n))===BigInt(view.posts),'supply, participants or publication count');
  for(const [address,amount] of view.holders)
    need(asset(mapping(word(BigInt(address)),0n))===amount,'holder balance');
  let credit=0n,stake=0n;
  const seen=new Set();
  for(const [id,row] of view.records){
    const got=holdingById(access,roles,id);
    for(const k of ['tokenId','owner','Epoch','Credit','Stake','Direct','Rewards','Pending'])
      need(got.account[k]===row[k],'account disagreement');
    for(const k of ['totalCredit','totalStaked','escrow'])
      need(got.pool[k]===view.pool[k],'pool disagreement');
    need(got.walletTokens===view.walletTokens,'test wallet balance');
    credit+=BigInt(got.account.Credit);stake+=BigInt(got.account.Stake);
    for(const post of row.posts??[]){
      // The receipt reader has already recomputed the id from the body,
      // writer epoch, program, token and sequence. Check all slot bindings.
      const n=pos(post.ID);
      need(pool(word(n))===BigInt(id)&&pool(word(n+1n))===BigInt(post.Writer)&&
        pool(word(n+2n))===BigInt(post.Epoch)&&!seen.has(post.Sequence),'publication disagreement');
      seen.add(post.Sequence);
    }
  }
  need(seen.size===view.posts&&credit===BigInt(view.pool.totalCredit)&&
    stake===BigInt(view.pool.totalStaked),'coverage');
  return {storagePoint:point,accountStorageCompared:true,supplyChecked:true,
    liabilitiesChecked:true,accountPaths:4,names:view.records.size,posts:seen.size,checkedSlots:count,
    trialZeroRecords:zeros,queriedName:false,proofOfEveryStorageKey:false,walletNonceCompared:false};
}

// Only store answers. A later run derives all requests again from the
// authenticated headers and receipt replay. Never dial a path from a file.
export async function collectPaths(history,point,policy,query){
  const ctx=context(history,point,policy),parts=[],sets=[];
  let total=0;
  for(let stage=0;stage<2;stage++){
    const ask=requests(ctx,parts);
    if(!ask.length)break;
    const replies=[];
    for(const req of ask){
      const result=await query(structuredClone(req));
      need((total+=line(result).length)<=limit,'proof bytes');
      replies.push(result);
    }
    parts.push(absorb(ctx,ask,replies));sets.push(replies);
  }
  need(!requests(ctx,parts).length,'more paths needed');
  const packet=line([schema,policy,point,sets]);
  need(packet.length<=limit,'packet bound');
  return {packet,report:verifyPaths(history,point,policy,packet)};
}

export function verifyPaths(history,point,policy,packet){
  const ctx=context(history,point,policy),parts=[];
  need(Buffer.isBuffer(packet)&&packet.length>0&&packet.length<=limit,'bounded input');
  const raw=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(packet),limit);
  need(Array.isArray(raw)&&raw.length===4&&raw[0]===schema&&raw[1]===policy&&raw[2]===point&&
    Array.isArray(raw[3])&&raw[3].length>0&&raw[3].length<=2&&line(raw).equals(packet),'wrong proof set');
  for(const replies of raw[3])parts.push(absorb(ctx,requests(ctx,parts),replies));
  need(!requests(ctx,parts).length,'missing reward branch');
  return compare(ctx,parts);
}

// Air-gapped collection. Match replies by account and exact slot set.
// Derive the second round only from a complete first round. A partial
// result is a request list, never authority to retain a recovery.
export function nextPaths(history,point,policy,replies){
  need(Array.isArray(replies)&&replies.length<=32&&lines(replies).length<=limit,'reply budget');
  const ctx=context(history,point,policy),parts=[],sets=[],answers=new Map();
  const index=(address,keys)=>{
    need(typeof address==='string'&&/^0x[0-9a-f]{40}$/.test(address)&&
      Array.isArray(keys)&&keys.length>0&&keys.length<=16,'address and slots');
    const list=keys.map(key);
    need(new Set(list).size===list.length,'repeated slot');
    return address+':'+list.sort().join(',');
  };
  for(const reply of replies){
    need(Array.isArray(reply?.storageProof)&&reply.storageProof.length<=16,'slot answer');
    const k=index(reply.address,reply.storageProof.map(item=>item.key));
    need(!answers.has(k),'repeated answer');
    answers.set(k,reply);
  }
  for(let i=0;i<2;i++){
    const ask=requests(ctx,parts);
    if(!ask.length)break;
    const missing=[],batch=[];
    for(const req of ask){
      const k=index(req.params[0],req.params[1]);
      if(!answers.has(k))missing.push(req);
      else{batch.push(answers.get(k));answers.delete(k)}
    }
    if(missing.length)return {complete:false,stage:i+1,missing};
    parts.push(absorb(ctx,ask,batch));
    sets.push(batch);
  }
  need(!answers.size&&!requests(ctx,parts).length,'unrequested or incomplete replies');
  const packet=line([schema,policy,point,sets]);
  verifyPaths(history,point,policy,packet);
  return {complete:true,packet};
}
