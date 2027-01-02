// Disconnect before reading an outside reference. Nothing in this reader posts a
// receipt, performs a lookup, signs, or promotes an observation to trusted status.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {networkInterfaces} from 'node:os';
import {startCommittee} from '../../../observer/finality.mjs';
import {word,proveSlots} from '../../../observer/state.mjs';
import {fields,tree,readHeader} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {clock,encode,hash,stamp,digest,beacon} from './collect.mjs';
import {direct} from './cold-holder.mjs';
import {slots,keys,chain,age,historyAddress,period,boundary,uint,checkPublicHead} from './common-window.mjs';

const historyCode='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const before=(a,b,e)=>uint(a)&&uint(b)&&a+e<b-e;
const same=(a,b)=>assert.deepEqual(a,b,'records disagree');
const shape=(x,k)=>assert(fields(x,k),'unexpected fields');
const value=t=>({slot:t.finalizedSlot,root:t.finalizedBeaconRoot,
  hash:t.executionHash,height:t.executionBlock,stateRoot:t.stateRoot});
const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal),'disconnect first');
const rules=Object.freeze({externalConfirmations:0,sourceIndependenceEstablished:false,initialTrustEstablished:false,
  timestampAuthenticated:false,independentCustody:false,completeBlockHistory:false,
  signingEnabled:false,publicTransactions:false,releaseEnabled:false});

export function bootstrapPin(b){
  shape(b,'version data');
  shape(b.data,'header current_sync_committee current_sync_committee_branch');
  shape(b.data.header,'beacon execution_block_hash execution_branch');
  const root=tree(b.data.header.beacon),slot=startCommittee(root,b).base;
  assert(boundary(slot),'occupied checkpoint required');
  return {slot,root,digest:hash(encode(b))};
}

export function outsideCheck(row,policy,older,mark,now){
  const {error:e,prior,recent,heldAt,referencePin,method}=policy;
  shape(policy,'method error prior recent heldAt referencePin');
  const manual=method==='outside';
  assert(manual||method==='public-example','explicit policy');
  shape(row,manual?'schema chain error began at header bootstrap':'schema chain mode error began at one two header bootstrap');
  assert(row.chain===chain&&row.error===e&&digest(referencePin)&&hash(encode(row))===referencePin,'different observation');
  const {root,slot}=readHeader(row.header);
  assert(older&&uint(now)&&uint(mark)&&mark<=now&&age(slot,row.began,row.at,e)&&row.at<=mark&&
    mark+e<stamp(slot)+1800&&uint(heldAt)&&heldAt-e>=stamp(prior.slot)&&heldAt+e<stamp(prior.slot)+3600&&before(heldAt,row.began,e),
    'unconfirmed first observation');
  same(prior,bootstrapPin(older));
  same(recent,bootstrapPin(row.bootstrap));
  assert(prior.slot%8192===0&&period(slot)===period(prior.slot)+2&&slot===recent.slot&&
    root===recent.root&&prior.root!==root,'fresh or retained bootstrap differs');
  if(manual){
    assert(row.schema==='caw/sepolia/window-local/1','example cannot establish origin');
  }else{
    assert(row.schema==='caw/sepolia/window-public-example/1'&&
      (row.mode==='public-example'||row.mode==='overlap-example'&&row.one===null),'example mode');
    for(const v of row.mode==='public-example'?[row.one,row.two]:[row.two])checkPublicHead(v,{root,slot});
  }
  return {slot,root};
}

const delivery='attested_header finalized_header finality_branch sync_aggregate signature_slot';
function update(u,full){
  shape(u,'version data');
  assert(u.version==='gloas','different fork');
  shape(u.data,delivery+(full?' next_sync_committee next_sync_committee_branch':''));
}

export function chronology(pack,label,ref,mark,e,now,method='outside'){
  const linked=pack.schema==='caw/sepolia/window-linked/1'||pack.schema==='caw/sepolia/window-linked-hold/1';
  const held=method==='public-example'&&['caw/sepolia/window-public-hold/1','caw/sepolia/window-linked-hold/1'].includes(pack.schema);
  shape(pack,'schema chain label began seen end update tip execution proof steps'+(held?' arrived':'')+
    (linked?' preceding':''));
  assert((held||pack.schema==='caw/sepolia/window-download/1'||pack.schema==='caw/sepolia/window-linked/1')&&
    pack.chain===chain&&pack.label===label,'route');
  update(pack.update,false);
  assert(Array.isArray(pack.steps)&&pack.steps.length===2,'two transitions required');
  for(const step of pack.steps)update(step,true);
  const {began,seen,end}=pack,u=pack.update.data;
  if(linked)assert.equal(readHeader(pack.preceding).root,u.finalized_header.beacon.parent_root);
  const slot=Number(u.finalized_header.beacon.slot),sig=Number(u.signature_slot),att=Number(u.attested_header.beacon.slot);
  if(held)assert(e===15&&uint(pack.arrived)&&began<=pack.arrived&&stamp(sig)<=pack.arrived&&
    seen-pack.arrived>=16&&seen-pack.arrived<=30,'invalid public hold');
  assert(uint(now)&&uint(seen)&&uint(sig)&&uint(att)&&age(slot,began,end,e)&&before(mark,began,e)&&
    began<=seen&&seen<=end&&end<=now&&mark+e<stamp(att)&&slot<=att&&att<sig&&stamp(sig)<=seen-e,
    'clock uncertainty or stale signature');
  assert(period(slot)===period(ref.slot)&&period(slot)===period(sig)&&slots(slot).includes(ref.slot),
    'outside reference is beyond the covered range');
  const expires=Math.min(stamp(slot)+1800,stamp(ref.slot)+3600)-e;
  assert(end<expires,'expired while collecting');
  return {slot,expires};
}

export async function reopenWindow(tip,proof,ref){
  const selected=slots(tip.finalizedSlot),expected=keys(tip.finalizedSlot);
  assert(selected.includes(ref.slot)&&beacon(ref.root),'no reference in range');
  let reads=0;
  const get=await proveSlots(tip,async (method,params)=>{
    assert(method==='eth_getProof'&&++reads===1,'unexpected operation');
    same(params,[historyAddress,expected,{blockHash:tip.executionHash,requireCanonical:true}]);
    return proof;
  },historyAddress,historyCode,expected);
  const anchors=selected.map((s,i)=>{
    const t=stamp(s+1),root=word(get(expected[2*i+1]));
    if(get(expected[2*i])!==BigInt(t)||!beacon(root)){
      throw Object.assign(Error('absent or overwritten history entry'),{code:'HISTORY_GAP'});
    }
    return {slot:s,root};
  });
  assert(reads===1&&new Set(anchors.map(x=>x.root)).size===4,'distinct entries required');
  same(anchors.find(a=>a.slot===ref.slot),ref);
  return anchors;
}

export function confirmSpan(held,bootstrap,packet,tip,span){
  offline();
  const input=Buffer.concat([Buffer.from(held.slot+'\n'+held.root+'\n'),...[bootstrap.data,...(span?packet.steps:[]).map(x=>x.data),packet.update.data].map(encode)]);
  assert(input.length<2**20);
  const g=decode(execFileSync('go',['run','-mod=readonly','.',span?'--stdin-span':'--stdin-root'],{
    cwd:fileURLToPath(new URL('../../onboard/chain/',import.meta.url)),input,timeout:150000,
    killSignal:'SIGKILL',stdio:['pipe','pipe','pipe'],maxBuffer:65536,
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
  assert(g.Start===held.slot&&g.Source===held.root&&g.Beacon===tip.finalizedBeaconRoot&&
    g.Slot===tip.finalizedSlot&&g.SignatureSlot===tip.signatureSlot&&g.MinParticipants>=342&&
    g.Participants===tip.participants&&g.Rotations===(span?2:0),'held span disagreement');
}

// An actual parent header, never a numeric allowance. Its SSZ hash must
// be the finalized beacon header's parent. Both clients also bind the
// earlier execution block's timestamp and its own parentBeaconBlockRoot.
export function parentLink(header,tip,execution){
  const previous=readHeader(header),f=Number(tip.slot),s=previous.slot;
  assert(Number.isSafeInteger(f)&&s<f&&f-s<=2&&s>=353024*32&&
    previous.root===tip.parent_root&&execution.executionTime===stamp(s)&&
    execution.parentBeaconBlockRoot===previous.message.parent_root,'wrong parent link');
  return {previousSlot:s,previousRoot:previous.root,parentOfPrevious:previous.message.parent_root};
}

function fromParent(peer,bootstrap,p,e,link){
  const s=startCommittee(peer.root,bootstrap).verify(p.update,p.execution,p.seen-e);
  same(parentLink(link,p.update.data.finalized_header.beacon,s),
    {previousSlot:s.executionTime===stamp(s.finalizedSlot-1)?s.finalizedSlot-1:s.finalizedSlot-2,
      previousRoot:p.update.data.finalized_header.beacon.parent_root,parentOfPrevious:s.parentBeaconBlockRoot});
  assert(s.finalizedSlot%32===0&&s.finalizedSlot>peer.slot&&s.signatureSlot>s.finalizedSlot&&
    period(s.signatureSlot)===period(peer.slot)&&s.participants>=342&&s.participants<=512,'linked return');
  return {...value(s),signatureSlot:s.signatureSlot,participants:s.participants,rotations:0};
}

// First-use comparisons have no old receipt. Both readers must follow
// the committee proved by the separately supplied starting root. This
// checks one same-period link only. It cannot grant trust in either input.
export function linkedFromStart(point,bootstrap,p){
  offline();
  const end=fromParent(point,bootstrap,p,15,p.preceding);
  confirmSpan(point,bootstrap,p,{finalizedSlot:end.slot,finalizedBeaconRoot:end.root,
    signatureSlot:end.signatureSlot,participants:end.participants},false);
  return end;
}

function fromEarlier(p,old,earlier,e,link){
  let active=startCommittee(old.root,earlier);
  const changes=[];
  for(const u of p.steps){
    const {next,rotation}=active.advance(u,p.seen-e);
    assert(rotation.finalizedSlot===active.period*8192&&rotation.from===active.period&&
      rotation.to===next.period&&u.data.next_sync_committee_branch[0]===u.data.attested_header.execution_block_hash,
      'missing boundary or transition');
    changes.push({from:rotation.from,to:rotation.to,slot:rotation.finalizedSlot,root:rotation.finalizedRoot,
      keys:hash(encode([u.data.next_sync_committee.pubkeys,u.data.next_sync_committee.aggregate_pubkey]))});
    active=next;
  }
  const t=active.verify(p.update,p.execution,p.seen-e);
  const end=value(t),final=bootstrapPin(p.tip);
  const previous=link?parentLink(link,p.update.data.finalized_header.beacon,t):null;
  assert((previous||t.executionTime===stamp(end.slot-1))&&final.slot===end.slot&&final.root===end.root&&
    p.tip.data.header.execution_block_hash===end.hash,'wrong finalized execution');
  same(p.tip.data.current_sync_committee,p.steps.at(-1).data.next_sync_committee);
  confirmSpan(old,earlier,p,t,true);
  confirmExecution(end,p,previous,link);
  return {t,end,changes,previous};
}

export function confirmExecution(x,p,previous=null,link=null){
  offline();
  const h=decode(execFileSync('go',['run','-mod=readonly',fileURLToPath(new URL('../lineage.go',import.meta.url)),previous?'--linked-execution':'--signed-execution'],{
    cwd:fileURLToPath(new URL('../../geth/',import.meta.url)),timeout:150000,killSignal:'SIGKILL',maxBuffer:65536,
    input:encode({signed:{slot:x.slot,root:x.root},tip:p.update.data.finalized_header,execution:p.execution,
      ...(previous?{previous:link.data.header.message}:{})}),
    stdio:['pipe','pipe','pipe'],env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
  same(h,{slot:x.slot,parent:x.hash,number:x.height,stateRoot:x.stateRoot,...previous});
}

// Authenticate the observed point itself before using its committee to
// follow any later update. Neither route takes keys from the proposed root.
export function directPoint(p,label,policy,earlier,reference,now){
  offline();
  shape(p,'schema chain label began arrived seen end update tip execution steps preceding');
  assert(p.schema==='caw/sepolia/direct-finality/1'&&p.chain===chain&&p.label===label);
  const {began,arrived,seen,end}=p,e=policy.error;
  const slot=policy.recent.slot;
  assert(e===15&&[began,arrived,seen,end,now].every(uint)&&before(reference.at,began,e)&&
    age(slot,began,end,e)&&began<=arrived&&seen-arrived>=16&&seen-arrived<=30&&
    seen<=end&&end<=now,'early evidence chronology');
  update(p.update,false);
  const u=p.update.data,att=Number(u.attested_header.beacon.slot),sig=Number(u.signature_slot);
  assert(uint(att)&&uint(sig)&&Number(u.finalized_header.beacon.slot)===slot&&
    slot<=att&&att<sig&&period(sig)===period(slot)&&stamp(sig)<=arrived&&stamp(sig)<=seen-e&&
    period(slot)===period(Math.floor((seen-stamp(0))/12)),'early signature timing');
  assert(Array.isArray(p.steps)&&p.steps.length===2,'two transitions required');
  for(const step of p.steps)update(step,true);
  const proof=fromEarlier(p,policy.prior,earlier,e,p.preceding);
  assert(proof.end.root===policy.recent.root,'different early finalized root');
  same(p.tip.data,reference.bootstrap.data);
  return proof;
}

async function verifyPacket(p,old,earlier,ref,e,link){
  const {t,end,changes,previous}=fromEarlier(p,old,earlier,e,link);
  same(p.tip.data.current_sync_committee,ref.bootstrap.data.current_sync_committee);
  const point={root:ref.header.data.root,slot:Number(ref.header.data.header.message.slot)};
  const f={at:p.seen,tip:p.update,execution:p.execution};
  const x=previous?fromParent(point,ref.bootstrap,p,e,link):direct(point,ref.bootstrap,f,[]);
  same(x,{...end,signatureSlot:t.signatureSlot,participants:t.participants,rotations:0});
  confirmSpan(point,ref.bootstrap,p,t,false);
  const anchors=await reopenWindow(t,p.proof,point);
  return {common:{changes,end,anchors,...(previous?{previous}:{})},votes:t.participants,signature:t.signatureSlot};
}

export async function verifyReturn({mode,policy,older,reference,mark,one,two,lateParents}){
  if(lateParents!==undefined){
    assert(mode==='historical'&&policy.method==='public-example','late parent is historical only');
    shape(lateParents,'schema scope one two');
    assert(lateParents.schema==='caw/sepolia/late-parents/1'&&lateParents.scope==='HISTORICAL_ONLY'&&
      lateParents.one&&lateParents.two,'two historical parents required');
  }
  offline();
  assert(mode==='current'||mode==='historical','explicit use required');
  const started=clock(),e=policy.error;
  const ref=outsideCheck(reference,policy,older,mark,started);
  const a=chronology(one,'publicnode',ref,mark,e,started,policy.method);
  const b=chronology(two,'lodestar',ref,mark,e,started,policy.method);
  same(one.schema,two.schema);
  same(a,b);
  const first=Math.min(one.began,two.began),last=Math.max(one.end,two.end);
  assert(last-first<=90,'widely separated downloads');
  if(mode==='current')assert(started<a.expires,'expired before checking');
  // Both paths are required even when a single service appears adequate.
  // In the public integration case only, check that both authenticated
  // states actually reproduce the gap rather than counting a tool failure.
  const inspect=async (p,parent)=>{
    try{return await verifyPacket(p,policy.prior,older,reference,e,parent)}
    catch(err){if(policy.method==='public-example'&&err.code==='HISTORY_GAP')return null;throw err}
  };
  assert(!lateParents||!Object.hasOwn(one,'preceding'),'cannot replace retained parents');
  const left=await inspect(one,one.preceding??lateParents?.one);
  const right=await inspect(two,two.preceding??lateParents?.two);
  if(!left&&!right)throw Object.assign(Error('incomplete history on both routes'),{code:'BOTH_GAPS'});
  assert(left&&right,'history unavailable on a route');
  same(left.common,right.common);
  offline();
  const stop=clock();
  assert(started<=stop&&(mode==='historical'||stop<a.expires),'clock reversed or expired');
  return {schema:'caw/sepolia/common-window/1',chain,
    scope:mode==='historical'?'HISTORICAL_ONLY':'TIMELY_RELATIVE_CHECK_ONLY',method:policy.method,
    ...left.common,expiresExclusive:a.expires,checkedAt:mode==='current'?stop:null,
    signatures:[left.signature,right.signature],votes:[left.votes,right.votes],
    readerPaths:2,verifiedEarlierRoots:4,...rules};
}
