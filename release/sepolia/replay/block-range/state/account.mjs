// Deliberately separate from the complete reader. Never run in response to an
// error from the post, receipt, full-history, or execution readers.
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {pathToFileURL} from 'node:url';
import {inspectEthereumStateProof,inspectTrieProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {chain,rangeHeaders,data,hash,need,tuple} from './trie.mjs';
import {collectParts} from './pieces.mjs';
import {accountsAt,verifyRoles,holding} from './read.mjs';
import {input,selection,privateResult} from './state.mjs';

function limited(values,context,from,kind,checkedSlots){
  return {
    scope:'LOCAL_FUNDED_HOLDINGS_ONLY',status:'INCOMPLETE_HISTORY',source:kind,
    point:context.point,end:context.end,headers:from.headers.length,
    ...values,proofs:4,checkedSlots,
    checkedPublications:0,publicationsRead:false,publicationHeightsProved:false,
    accountHistoryComplete:false,transferHistoryRecovered:false,aggregateCustodyProved:false,
    operatorIndependenceProved:false,tipAuthenticationEstablished:false,
    signingAuthorityRecovered:false,publicFinality:false,transactionReplay:false
  };
}

export function checkpoint(parts,pins) {
  const from=collectParts(parts,pins);
  need(!from.posts.size,'exclude publications');
  return {from,root:chain(from.headers,pins.point,pins.end,pins.tip)};
}

// The trial's complete storage tables may include touched-zero cells. As in
// readState, verify that exact representation against every proven root.
export function fromTables(parts,pins) {
  const {from,root}=checkpoint(parts,pins);
  for(const [nodes,accounts] of from.copies){
    let getters;
    try{getters=accountsAt(root,nodes,accounts,pins.binding);}
    catch{continue;} // Only a different copy under the same pin may repair it.
    const checkedSlots=accounts.reduce((n,a)=>n+a[2].length,0);
    return limited(holding(getters,accounts,pins.name),pins,from,'TRIAL_TABLES',checkedSlots);
  }
  throw Error('missing storage at '+pins.point);
}

function rows(raws,visit){
  let total=0,records=0;
  for(const raw of raws){
    need(Buffer.isBuffer(raw)&&raw.length>0&&raw.length<=8*1024*1024&&(total+=raw.length)<=16*1024*1024,'file bounds');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(raw);
    let at=0;
    while(at<text.length){
      const i=text.indexOf('\n',at);
      const s=text.slice(at,i<0?text.length:i).replace(/\r$/,'');
      at=i<0?text.length:i+1;
      need(s.length&&s.length<=192*1024&&++records<=512,'record bounds');
      const line=parseBoundedJson(s,192*1024);
      if(line?.jsonrpc!==undefined){
        need(line.jsonrpc==='2.0'&&Object.hasOwn(line,'result')&&!Object.hasOwn(line,'error'),'rpc');
        visit(line.result);
      }else visit(line);
    }
  }
}

const keyOf=s=>{
  need(typeof s==='string'&&/^0x[0-9a-f]{1,64}$/.test(s),'storage key');
  return '0x'+s.slice(2).padStart(64,'0');
};

// This path accepts ordinary eth_getProof responses only. No storage dump,
// receipts, account export, code bytes, or post bodies. Validate every claim
// before mapping any key. Unknown and proven-empty are distinct.
export function fromProofs(headers,roles,raws,pins) {
  return sparse(headers,roles,raws,pins,false);
}

// Only our old local EVM captures use retained zero leaves. This explicitly
// selected input type and record tag cannot be used through fromProofs.
// It is never a retry or exception handler for a failed Ethereum proof.
export function fromTrialProofs(headers,roles,raws,pins) {
  return sparse(headers,roles,raws,pins,true);
}

// Exported for the offline request planner. This returns no view. Its getters
// still throw when a required, independently verifiable slot is missing.
function inspectParts(headers,roles,raws,pins,trial,checkedRows) {
  verifyRoles(roles,pins.binding);
  const {from,root}=checkpoint(headers,pins);
  need(from.copies.length===0,'headers only');
  return inspectSlots(roles,raws,trial,checkedRows,from,root);
}

// This entry point requires the full independently bounded chain. Never
// accept legacy zero records or a substituted state root on this path.
export function rangeSlots({headers,pairs,end,origin,tip,binding},raws){
  verifyRoles(pairs,binding);
  const root=rangeHeaders(headers,end,tip,origin);
  return inspectSlots(pairs,raws,false,undefined,{headers},root);
}

function inspectSlots(roles,raws,trial,checkedRows,from,root){
  const targets=new Map(roles.map(([address,code])=>[address,{code,cells:new Map()}]));
  let count=0;
  const oldZeros=[];
  function add(target,key,n) {
    const was=target.cells.get(key);
    need(was===undefined||was===n,'different values');
    if(was===undefined){need(++count<=1024,'slot bound');target.cells.set(key,n);}
  }
  rows(raws,line=>{
    if(trial&&tuple(line,4)&&line[0]==='local-zero-v1'){
      need(targets.has(line[1]),'proof role');
      data(line[2],32);
      oldZeros.push(line);
      return;
    }
    const target=targets.get(line?.address);
    need(target&&Array.isArray(line.storageProof)&&line.storageProof.length<=16,'proof role');
    const keys=line.storageProof.map(s=>keyOf(s.key));
    const claim=inspectEthereumStateProof(line,{stateRoot:root,address:line.address,storageKeys:keys});
    need(claim.proofVerified&&claim.accountExists&&claim.codeHash===target.code,'program proof');
    if(checkedRows)checkedRows.push(line);
    target.root=claim.storageHash;
    for(const {key,value} of claim.storage)add(target,key,BigInt(value));
  });
  for(const [,address,key,nodes] of oldZeros){
    const target=targets.get(address);
    need(target.root,'unproven account');
    const slot=inspectTrieProof(target.root,hash(data(key,32)),nodes);
    need(slot.exists&&slot.value==='0x80','trial zero');
    add(target,key,0n);
  }
  const access=roles.map(([id])=>slot=>{
    const cells=targets.get(id).cells,key='0x'+slot.toString('hex');
    need(cells.has(key),'missing holding path');
    return cells.get(key);
  });
  // Only verified paths can be subtracted from a request. Even a known
  // zero must have a membership or exclusion proof under the right root.
  const missing=keys=>keys.map((slots,i)=>{
    const target=targets.get(roles[i][0]);
    return slots.filter(k=>!target.root||!target.cells.has('0x'+k.toString('hex')));
  });
  return {access,from,count,zeros:oldZeros.length,missing,
    completeRoles:[...targets.values()].every(role=>!!role.root)};
}

// For transport and local consolidation only. Unlike verifiedPaths this
// accepts deliberately partial sets. No values are returned until the
// complete supplied set has passed verification under the same root.
export function checkedProofRows(headers,roles,raws,pins) {
  const verified=[];
  const {count}=inspectParts(headers,roles,raws,pins,false,verified);
  return {verified,count};
}

export function verifiedPaths(headers,roles,raws,pins,trial=false) {
  const checked=inspectParts(headers,roles,raws,pins,trial);
  need(checked.completeRoles,'unproven role');
  return checked;
}

// Returns missing keys only, never a partial balance. The second route
// cannot be planned until all four roles and the first round are proved.
export function gaps(headers,roles,raws,pins,trial,initial,follow) {
  const {missing,from,access,completeRoles}=inspectParts(headers,roles,raws,pins,trial);
  // A fast repair can choose which opening keys still matter after the
  // entire input has passed inspection. Always subtract verified slots.
  const base=missing(typeof initial==='function'?initial(access,missing):initial);
  if(base.some(group=>group.length))return {headers:from.headers,keys:base,second:false};
  need(completeRoles,'unproven role');
  return {headers:from.headers,keys:missing(follow(access,missing)),second:true};
}

function sparse(headers,roles,raws,pins,trial) {
  const {access,from,count,zeros}=verifiedPaths(headers,roles,raws,pins,trial);
  const values=holding(access,roles,pins.name);
  if(!trial)return limited(values,pins,from,'ETH_GET_PROOF',count);
  return {...limited(values,pins,from,'TRIAL_PATHS',count),trialZeroRecords:zeros};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,p,n,tip,binding,...files]=process.argv.slice(2);
    need([p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v))&&files.length&&files.length<=64,'arguments');
    const pins={point:Number(p),end:Number(n),tip,binding,name:selection()};
    function* take(paths){for(const f of paths)yield input(f);}
    if(mode==='tables')privateResult(fromTables(take(files),pins));
    else{
      const limit=files.indexOf('--');
      need(['proofs','trial-paths'].includes(mode)&&limit>=2&&limit<files.length-1&&files.lastIndexOf('--')===limit,'arguments');
      const raw=input(files[0]);
      need(raw.length<=2048,'roles');
      const roles=parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(raw));
      const reader=mode==='proofs'?fromProofs:fromTrialProofs;
      privateResult(reader(take(files.slice(limit+1)),roles,take(files.slice(1,limit)),pins));
    }
  }catch(err){
    const mode=process.argv[2];
    const plan=mode==='trial-paths'?'trial-repair':mode==='proofs'?'repair':null;
    const gap=err.message==='unproven role'||err.message==='missing holding path';
    const safe=/^(missing (?:header|storage at) [0-9]{1,4}|exclude publications)$/.test(err.message);
    // Only name a repair route for missing evidence, never for a bad proof.
    // Do not interpolate any path, selection, selector or pin from the request.
    const detail=gap&&plan
      ? (err.message==='unproven role'?'Missing account proof':'Missing storage proof')+
        '. Run plan.mjs '+plan+' with the same block, pins and retained replies. Then verify again.'
      : safe ? err.message : 'Check held proofs, external pins, selected point and local name.';
    console.error('INCOMPLETE. '+detail);
    process.exitCode=1;
  }
}
