// Offline comparison and per-name recovery from raw held records. A digest can
// identify a replay. It cannot prove when, where or by whom the inputs were held.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {input,selection,privateResult} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {fingerprint} from './fingerprint.mjs';
import {allTrialViews,flags,selected} from './recover.mjs';
import {transfer} from './verify.mjs';
import {checkStorage} from './storage.mjs';
import {verifyPaths} from './custody-paths.mjs';
import {timeline} from './activity.mjs';

const checkpoints=[7,13,17,19,20,25,97,98,99,169,170];
const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&s!=='0'.repeat(64);
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const subset=(h,points)=>fingerprint({...h,views:new Map(points.map(p=>[p,h.views.get(p)]))});
const byKey=(a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0;

// Fixed rows. Receipt positions and authenticated block identifiers are used
// instead of the transaction hashes a provider attaches to receipt objects.
function frame(h,n,v){
  const actions=h.events.filter(e=>e.height===n).map(e=>Object.entries(e).sort(byKey));
  const holders=Array.from(v.holders,([key,value])=>[key,String(value)]).sort(byKey);
  return [n,subset(h,[n]),v.applied,v.moves,v.active,v.deposited,v.withdrawn,v.surplus,
    v.issued,holders,actions];
}
export function build(files,{end,tip,binding,control}){
  need(end===12?control==='example':digest(control),'outside comparison');
  return committed(files,{end,tip,binding,control},null);
}

// Separate prospective exercise. The two operators may never have received
// an 11-view summary from the builder. Both must verify complete state proofs.
// Old and new commitments, offers and responses are not interchangeable.
export function buildWithState(files,{end,tip,binding},proofs){
  need(Array.isArray(proofs)&&proofs.length===2&&proofs.every(Buffer.isBuffer),'two storage snapshots');
  return committed(files,{end,tip,binding,control:null},proofs);
}

export function buildWithPaths(files,{end,tip,binding},proofs,policy){
  need((policy==='paths'||policy==='legacy-zero'&&end===170)&&
    Array.isArray(proofs)&&proofs.length===2&&proofs.every(Buffer.isBuffer),'ordinary proof sets');
  return committed(files,{end,tip,binding,control:null},proofs,policy);
}

function committed(files,{end,tip,binding,control},proofs,policy=null){
  const example=end===12;
  const h=allTrialViews(files,{end,tip,binding});
  const at=example?12:20;
  const handoff=transfer(h,at-1,at);
  const current=h.views.get(end);
  need(h.receipts===(example?17:29)&&current.records.size===2&&current.posts===(example?2:3)&&
    current.reverted===(example?1:2)&&h.views.size===end-4,'trial totals');
  if(!example&&!proofs)need(subset(h,checkpoints)===control,'previously compared account views');
  const heights=example?[11,12]:[97,170];
  if(proofs)for(const [index,point] of heights.entries()){
    const checked=policy?verifyPaths(h,point,policy,proofs[index]):checkStorage(h,point,proofs[index]);
    need(checked.accountStorageCompared&&checked.supplyChecked&&checked.liabilitiesChecked&&
      checked.names===2&&checked.accountPaths===4&&checked.storagePoint===point,'storage incomplete');
  }
  const detail=proofs?{checkedStorageHeights:heights,allHeightsStorageChecked:false}:{};
  const activity=timeline(files,{end,tip,binding});
  const frames=Array.from(h.views,([n,v])=>frame(h,n,v));
  const preimage=policy?['caw/held-slots/1',policy,end,tip,binding,heights,frames]:proofs?['caw/held-storage/1',end,tip,binding,heights,frames]:
    ['caw/held-recovery/1',end,tip,binding,control,frames];
  const commitment=hash(preimage);
  // The offline EELS control changes the headers and world roots. Permit
  // private reads but never issue a custody commitment for that rehearsal.
  const derived=h.headers.some(row=>row[12]==='0x'+Buffer.from('CAW/DERIVED-PRACTICE/1').toString('hex'));
  const scope=derived?'DERIVED_PRACTICE_ONLY':policy?(example?'INVENTED_PATHS_CONTROL':policy==='paths'?
    'LOCAL_PROSPECTIVE_PATHS':'LOCAL_RETAINED_ZERO_ONLY'):proofs?(example?'INVENTED_STORAGE_CONTROL':'LOCAL_PROSPECTIVE_STORAGE'):
    (example?'INVENTED_CONTROL':'LOCAL_TRIAL_ONLY');
  const receipt={scope,blocks:end,receipts:h.receipts,...detail,
    failed:current.reverted,firstView:5,views:frames.length,priorViewsCompared:example||proofs?0:checkpoints.length,
    names:current.records.size,posts:current.posts,handoff,activity:activity.summary.counts,
    commitment,captureTimeAuthenticated:false,priorPossessionProved:false,independentOperationProved:false,
    keyOrNonceRestored:false,storageCompared:!!proofs,...flags};
  // A verifier needs the actual rows or equivalent information, not the public
  // commitment alone. This is an equality check, not a possession protocol.
  function answer(prior,challenge){
    need(!derived,'practice cannot answer a custody challenge');
    need(prior===commitment&&digest(challenge)&&![prior,control,binding,tip.slice(2)].includes(challenge),'challenge');
    return {...receipt,challenge,response:hash(['caw/held-response/1',challenge,preimage])};
  }
  function verify(prior,challenge,response){
    const actual=answer(prior,challenge);
    need(digest(response)&&actual.response===response,'different restoration');
    return {...actual,matched:true};
  }
  // Called only after verification. Keep full text once, and emit account
  // changes only at boundaries where the name's state actually changed.
  function read(prior,challenge,response,name){
    verify(prior,challenge,response);
    return historyFor(selected(h,end,name).account.tokenId);
  }
  function readTransfer(prior,challenge,response){
    verify(prior,challenge,response);
    return historyFor(h.views.get(at).transfers.at(-1).ID);
  }
  function historyFor(token){
    const scope=receipt.scope;
    const changes=[];
    let previous;
    for(const [height,v] of h.views){
      const a=v.records.get(token);
      if(!a)continue;
      const {posts,tokenId,...values}=a;
      const state={...values,postIds:(posts??[]).map(p=>p.ID)};
      const digest=hash(state);
      if(digest!==previous)changes.push({height,block:v.head,...state});
      previous=digest;
    }
    return {scope,privateOutput:true,through:end,changes,history:activity.byToken(token),
      accountStorageCompared:!!proofs,...detail,walletNonceRecovered:false,...flags};
  }
  // Restoring public history never requires another person's availability.
  // Keep it separate from the prospective peer and witness comparisons.
  function standalone(request){
    need(policy,'only already verified path trials');
    const basis={scope:receipt.scope,privateOutput:true,through:end,priorHolderAgreementRequired:false,
      peerChecked:false,preOutageCustodyProved:false,offlineReconstructionOnly:true,
      checkedStorageHeights:heights,allHeightsStorageChecked:false,walletNonceRecovered:false,...flags};
    if(request!==undefined){
      const token=selected(h,end,request).account.tokenId;
      return {...basis,selected:historyFor(token)};
    }
    const accounts=[],publications=new Map();
    for(const token of [...current.records.keys()].sort()){
      const {changes,history}=historyFor(token);
      const {posts,...activity}=history;
      const ids=posts.map(p=>{
        const known=publications.get(p.ID);
        need(!known||hash(known)===hash(p),'inconsistent duplicated publication');
        publications.set(p.ID,p);
        return p.ID;
      });
      need(changes.at(-1).postIds.every(id=>publications.get(id)?.token===token),'missing post');
      accounts.push({changes,history:{...activity,postRefs:ids}});
    }
    need(publications.size===current.posts,'complete publication list');
    const posts=[...publications.values()].sort((a,b)=>a.Sequence-b.Sequence);
    for(const p of posts)need(current.records.has(p.token),'known author');
    return {...basis,accounts,posts,transfers:current.transfers,
      pool:current.pool,deposited:current.deposited,withdrawn:current.withdrawn,
      surplus:current.surplus,issued:current.issued,walletTokens:current.walletTokens,
      holders:Array.from(current.holders,([account,balance])=>[account,String(balance)]).sort(byKey),
      socialCounts:receipt.activity,receiptCount:h.receipts,failedReceipts:current.reverted,
      allViewsReplayed:frames.length,handoff};
  }
  return {receipt,answer,verify,read,readTransfer,standalone};
}

export function main(argv){
  const [mode,which,tip,binding,control,...tail]=argv;
  need(which==='trial'||which==='example','profile');
  need(['commit','answer','verify','read','read-transfer'].includes(mode),'command');
  const args=tail.splice(0,mode==='commit'?0:mode==='answer'?2:3);
  need(tail.length&&tail.length<=64,'files');
  let total=0;
  const files=tail.map(path=>{
    const data=input(path); total+=data.length;
    need(total<=32*1024*1024,'total input');
    return data;
  });
  const run=build(files,{end:which==='trial'?170:12,tip,binding,control});
  if(mode==='commit')return run.receipt;
  if(mode==='answer')return run.answer(...args);
  const checked=run.verify(...args);
  if(mode==='read-transfer')return run.readTransfer(...args);
  return mode==='verify'?checked:run.read(...args,selection());
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(main(process.argv.slice(2)))}
  catch{console.error('INCOMPLETE. Check the independently held pins, challenge and local records.');process.exitCode=2}
}
