// Local Cancun archive, kept separate from both fixed rehearsal formats.
// Consume all names before any optional local selection. No network calls.
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {lstatSync,realpathSync,readdirSync,openSync,closeSync,constants,fsyncSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need,rangeHeaders,word,data,mapping} from '../state/trie.mjs';
import {verifyRoles} from '../state/read.mjs';
import {baseKeys,route} from '../state/plan.mjs';
import {rangeSlots} from '../state/account.mjs';
import {ordinary} from '../state/pieces.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {recoverRange,selected,unpack,flags,bindingOf,programs} from './recover.mjs';
import {fromHistory} from './activity.mjs';
import {matchView} from './custody-paths.mjs';
import {file} from './private-files.mjs';
import {emptyRoot} from './receipts.mjs';

export const names=['chain-id.json','blocks.ndjson','receipts.ndjson','proofs.ndjson','slots.ndjson'];
export const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
export const bytes=b=>createHash('sha256').update(b).digest('hex');
export const digest=x=>bytes(Buffer.from(JSON.stringify(x)));
const json=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b),2048);
const valid=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)&&!/^0+$/.test(x);
const key=b=>'0x'+b.toString('hex');
const byToken=(a,b)=>a.tokenId<b.tokenId?-1:a.tokenId>b.tokenId?1:0;
const tag=key(Buffer.from('CAW/DERIVED-PRACTICE/1'));

export function one(path,max){
  const st=lstatSync(path);
  need(realpathSync(path)===path&&st.isFile()&&st.nlink===1&&st.size<=max,'private regular file');
  return file(path);
}
export function privateDir(path){
  const st=lstatSync(path);
  need(st.isDirectory()&&st.uid===process.getuid()&&!(st.mode&0o077)&&realpathSync(path)===path,
    'private directory');
}
export function put(path,raw){
  privateDir(dirname(path));
  const fd=openSync(path,'wx',0o600);
  try{writeFileSync(fd,raw);fsyncSync(fd)}finally{closeSync(fd)}
  const dir=openSync(dirname(path),constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  try{fsyncSync(dir)}finally{closeSync(dir)}
}
export function pin(path){
  const s=one(path,66).toString('utf8').replace(/\r?\n$/,'');
  need(valid(s),'outside digest');
  return s;
}

export function limits(n,parent,roles){
  need(typeof n==='string'&&/^[1-9][0-9]{0,3}$/.test(n)&&+n>=5&&+n<=4096&&valid(parent),
    'height and parent');
  const binding=bindingOf(roles);
  verifyRoles(roles,binding);
  need(roles.every(([address,code])=>BigInt(address)>0n&&BigInt(code)>0n),'nonzero programs');
  return {end:+n,origin:'0x'+parent,binding,roles};
}
export function settings(n,parent,programs){
  return limits(n,pin(parent),json(one(programs,2048)));
}

export function commitment({origin,end,tip,binding},round){
  need(valid(round)&&'0x'+round!==origin&&'0x'+round!==tip&&round!==binding,
    'separate round');
  return digest(['caw/local-range/1',round,11155111,origin,end,tip,binding]);
}

// The observer supplies their OWN headers + four terminal account proofs.
export function anchor(options,blockBytes,proofBytes,step=()=>{}){
  step('BLOCK_COVERAGE');
  const {end,origin,binding}=options;
  const rows=unpack([blockBytes],end);
  const {blocks}=rows;
  const lineCount=b=>b.toString('utf8').split(/\r?\n/).filter(Boolean).length;
  need(blocks.size===end&&!rows.batches.size&&!rows.proofs.length&&lineCount(blockBytes)===end,
    'outside coverage');
  const ordered=Array.from({length:end},(_,i)=>{
    const candidates=blocks.get(i+1);
    need(candidates?.length===1,'one canonical block');
    return candidates[0];
  });
  step('HEADER_FORMAT');
  const tip=ordered.at(-1).hash,headers=ordered.map(ordinary);
  step('BLOCK_TIME');
  let prior=0n;
  for(const h of headers){
    const time=h[11]==='0x'?0n:BigInt(h[11]);
    need(time>prior&&time<(1n<<64n),'header position');
    prior=time;
  }
  step('HEADER_LINKS');
  need(headers.every(h=>h[16]===emptyRoot),'withdrawals');
  const root=rangeHeaders(headers,end,tip,origin);
  step('PROGRAM_PROOFS');
  const state=unpack([proofBytes],end),{proofs}=state;
  need(!state.blocks.size&&!state.batches.size&&proofs.length===4&&lineCount(proofBytes)===4,
    'outside coverage');
  const found=programs(proofs,root,binding);
  need(options.roles.every(([address],i)=>found[i]===address),'four ordered programs');
  return {...options,tip};
}

// Request *all* storage keys needed by this history, including original
// authors, pending earnings paths and every pool participant. Only verified
// first-round values may determine the second-round keys.
const rows=sets=>Buffer.concat(sets.map(encode));
export function walk(history,answers){
  const {pairs:roles,views,end}=history;
  const view=views.get(end);
  need(view&&view.records.size>=1&&view.records.size<=128&&view.holders.size<=256&&
    view.posts<=256&&answers.length<=96,'bounded recovery profile');
  const unique=roles.map(()=>new Map());
  let count=0;
  function add(group,i){
    for(const slot of group){
      const k=key(slot);
      if(!unique[i].has(k)){need(++count<=1024,'maximum distinct slots');unique[i].set(k,slot)}
    }
  }
  const full=group=>group.forEach(add);
  const names=[...view.records.values()].sort(byToken);
  for(const a of names){
    full(baseKeys(roles,data(a.tokenId,32),a.Stake==='0'));
    for(const post of a.posts??[]){
      const n=BigInt(key(mapping(data(post.ID,32),12n)));
      add([word(n),word(n+1n),word(n+2n)],2);
    }
  }
  add([word(2n)],0);
  add([word(7n),word(11n)],2);
  for(const who of view.holders.keys())add([mapping(word(BigInt(who)),0n)],0);
  const raw=rows(answers);
  need(raw.length<=8<<20,'proof bytes');
  const checked=rangeSlots(history,raw.length?[raw]:[]);
  const {access,missing}=checked;
  function request(){
    const req=[],wanted=missing(unique.map(group=>[...group.values()]));
    for(const [i,keys] of wanted.entries()){
      const group=keys.map(key).sort();
      for(let j=0;j<group.length;j+=16)req.push({jsonrpc:'2.0',id:req.length+1,method:'eth_getProof',
        params:[roles[i][0],group.slice(j,j+16),{blockHash:view.head,requireCanonical:true}]});
    }
    return req;
  }
  const first=request();
  if(first.length)return {complete:false,stage:1,ask:first};
  need(checked.completeRoles,'program coverage');
  for(const a of names)full(route(access,data(a.tokenId,32)));
  const second=request();
  if(second.length)return {complete:false,stage:2,ask:second};
  const keys=answers.reduce((n,r)=>n+r.storageProof.length,0);
  need(keys===checked.count&&checked.count===count&&checked.zeros===0,'repeated or unused slots');
  const check=matchView(view,roles,end,checked);
  return {complete:true,check};
}

function fingerprint(parts){
  return digest(['caw/held-range/1',names.map((n,i)=>[n,parts[i].length,bytes(parts[i])])]);
}
export function rebuild(parts,options,round,outside,step=()=>{}){
  step('CHAIN_PROFILE');
  need(parts.length===5&&json(parts[0])==='0xaa36a7','local chain profile');
  const pins=anchor(options,parts[1],parts[3],step);
  step('OUTSIDE_REFERENCE');
  need(valid(outside)&&commitment(pins,round)===outside,'outside reference mismatch');
  step('RECEIPT_GROUPS');
  const groups=unpack([parts[2]],pins.end);
  need(!groups.blocks.size&&!groups.proofs.length&&[...groups.batches.values()].every(g=>g.length===1),
    'unexpected receipt alternatives');
  step('RECEIPTS_AND_LEDGER');
  const history=recoverRange(parts.slice(1,4),pins);
  step('STORAGE_PATHS');
  const view=history.views.get(pins.end);
  const raw=new TextDecoder('utf8',{fatal:true}).decode(parts[4]);
  const lines=raw.split(/\r?\n/).filter(Boolean);
  need(lines.length>0&&lines.length<=96,'bounded slot sets');
  const answers=lines.map(s=>{
    const item=parseBoundedJson(s,192<<10);
    if(!Object.hasOwn(item,'result'))return item;
    need(item.jsonrpc==='2.0'&&!Object.hasOwn(item,'error'),'RPC envelope');
    return item.result;
  });
  const checked=walk(history,answers);
  need(checked.complete,'missing terminal paths');
  step('ACCOUNT_HISTORY');
  const timeline=fromHistory(history);
  const accounts=[...view.records.values()].sort(byToken);
  const {changes,events}=history;
  const derived=history.headers.some(h=>h[12]===tag);
  const eligible=changes.filter(m=>m.funded&&m.writerAtPriorEpoch);
  const fullyFunded=eligible.filter(m=>['credit','stake','direct','rewards','pending'].every(k=>BigInt(m[k])>0n));
  const report={scope:derived?'DERIVED_PRACTICE_ONLY':'LOCAL_RANGE_COMPARISON_ONLY',
    blocks:pins.end,receiptCount:history.receipts,reverted:view.reverted,names:accounts.length,
    posts:view.posts,actions:events.length,transfers:changes.length,fundedWriterTransfers:eligible.length,
    positiveFiveComponentTransfers:fullyFunded.length,
    terminalSlots:checked.check.checkedSlots,storagePoint:pins.end,
    completeReceiptHistoryCompared:true,terminalValuesCompared:true,
    selectedNameRequested:false,allHeightsStorageChecked:false,eligibleForWitness:false,
    builderOutageProved:false,signingEnabled:false,...flags};
  const book={report,accounts,changes,events,transfers:view.transfers,
    programAndHistory:outside,pool:view.pool,issued:view.issued,deposited:view.deposited,
    withdrawn:view.withdrawn,surplus:view.surplus,walletTokens:view.walletTokens};
  const receipt={schema:'caw/local-range-receipt/1',reference:outside,backup:fingerprint(parts),
    result:digest(['caw/local-range-result/1',round,book])};
  const byName=name=>{
    const {account,transfers}=selected(history,pins.end,name);
    const tag=account.tokenId;
    return {report,account,transfers,changes:changes.filter(m=>m.token===tag),activity:timeline.byToken(tag)};
  };
  // Presentation only. Keep the old receipt and all challenge bytes intact.
  return {report,book,receipt,byName,blockTimes:history.headers.map(h=>BigInt(h[11]).toString())};
}

export function openParts(dir){
  privateDir(dir);
  need(JSON.stringify(readdirSync(dir).sort())===JSON.stringify([...names].sort()),'five ordinary files');
  return names.map(n=>one(join(dir,n),n==='chain-id.json'?64:8<<20));
}
export function run(args){
  const [mode,n,origin,roles,round,claim,folder,...rest]=args;
  const options=settings(n,origin,roles);
  const secret=pin(round);
  if(mode==='reference'){
    need(rest.length===1,'observer inputs');
    const pins=anchor(options,one(claim,8<<20),one(folder,8<<20));
    put(rest[0],Buffer.from(commitment(pins,secret)+'\n'));
    return {scope:'LOCAL_HEADERS_ONLY',height:pins.end,programs:4,independentCustody:false};
  }
  const dated=mode==='all'&&rest.length===3;
  need(['seal','check','all','one'].includes(mode)&&(dated||rest.length===(['check','seal'].includes(mode)?1:2)),
    'mode');
  const restored=rebuild(openParts(folder),options,secret,pin(claim));
  const expected=encode(restored.receipt);
  if(mode==='seal')put(rest[0],expected);
  else{
    need(one(rest[0],1024).equals(expected),'different backup, history or recovered account set');
    if(mode==='all'||mode==='one'){
      // The local selector is requested only *after* the full private comparison.
      const value=mode==='all'?restored.book:restored.byName(selection());
      const safe=JSON.stringify(value).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
        c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
      put(rest[1],Buffer.from(safe+'\n'));
      if(dated)put(rest[2],encode(restored.blockTimes));
    }
  }
  return restored.report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{privateResult(run(process.argv.slice(2)))}
  catch{
    console.error('INCOMPLETE. Check the independent range, saved reference, ordinary responses and private paths.');
    process.exitCode=2;
  }
}
