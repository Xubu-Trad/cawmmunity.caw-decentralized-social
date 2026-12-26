// Reopen the original six ordinary *responses*, without an intake directory,
// running RPC source or builder index. No fallback to a terminal-only proof.
// Only the previously selected local trial can accept retained zero leaves.
import {join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {sealedSource,source} from './custody-disk.mjs';
import {collect} from './acquire.mjs';
import {allTrialViews,flags,recoverRange,selected} from './recover.mjs';
import {fromHistory} from './activity.mjs';
import {buildWithPaths} from './custody.mjs';
import {nextPaths} from './custody-paths.mjs';
import {main as outside} from './custody-reference.mjs';
import {settings,pin,one,put,bytes,encode,digest} from './range-reader.mjs';
import {apply,link,decoded} from './associated-reader.mjs';

const same=(a,b)=>encode(a).equals(encode(b));
const values=['credit','stake','direct','rewards','pending'];
const order=(a,b)=>a.tokenId<b.tokenId?-1:a.tokenId>b.tokenId?1:0;
const ranked=v=>[...v.records.values()].sort(order);
const scope=(v)=>[ranked(v),v.pool,v.issued,v.transfers,[...v.holders].map(([a,b])=>[a,String(b)]),
  v.deposited,v.withdrawn,v.walletTokens,v.surplus,v.reverted,v.posts];

// Keep the two proofs and the whole six-file digest in the local seal.
// Compare the receipt implementation used by the holder exchange with the
// more general transfer reader. Both use the same ledger implementation.
export async function restore({legacy,linked,n,parent,programs,round,reference,folder,raw,binary}){
  need(typeof linked==='boolean'&&typeof legacy==='boolean'&&
    (n==='170'||n==='12'&&!legacy)&&!!raw===linked&&!!binary===linked,'exact evidence policy');
  const opts=settings(n,parent,programs);
  const {end,binding}=opts,heights=end===12?[11,12]:[97,170];
  const policy=legacy?'legacy-zero':'paths';
  const store=sealedSource(folder,heights);
  const keys=['chain-id.json','blocks.ndjson','receipts.ndjson','proofs.ndjson',
    ...heights.map(n=>'slots-'+n+'.ndjson')];
  const parts=keys.map(store.take);
  const ref=await outside(['match',end===12?'example':'trial',round,programs,reference,
    'records',join(folder,keys[1]),join(folder,keys[3])]);
  need(ref.binding===binding&&ref.end===end,'outside program order');
  const config={...opts,tip:ref.tip};
  const reader=source(store,end);
  const {files}=await collect([reader.reader],config);
  reader.complete();
  const history=allTrialViews(files,config);
  const packets=heights.map(h=>{
    const r=nextPaths(history,h,policy,store.slot(h));
    need(r.complete,'both original storage points required');
    return r.packet;
  });
  const fixed=buildWithPaths(files,config,packets,policy);
  const check=fixed.receipt;
  need(check.storageCompared&&same(check.checkedStorageHeights,heights)&&
    check.scope!=='DERIVED_PRACTICE_ONLY','original response profile only');
  const chain=recoverRange(files,config),view=chain.views.get(end);
  need(same(scope(view),scope(history.views.get(end)))&&same(chain.events,history.events)&&
    check.receipts===chain.receipts&&history.receipts===chain.receipts,'different account history');
  const timeline=fromHistory(chain);
  const accounts=ranked(view),{events,changes}=chain;
  const funded=changes.filter(x=>x.funded&&x.writerAtPriorEpoch);
  const full=funded.filter(x=>values.every(k=>BigInt(x[k])>0n));
  need(full.length>0,'funded writer transfer required');
  const base={scope:check.scope,storagePolicy:policy,checkedStorageHeights:heights,
    originalComparisonViews:check.views,blocks:end,receiptCount:chain.receipts,
    reverted:view.reverted,names:accounts.length,posts:view.posts,actions:events.length,
    transfers:changes.length,fundedWriterTransfers:funded.length,positiveFiveComponentTransfers:full.length,
    completeReceiptHistoryCompared:true,terminalValuesCompared:true,selectedNameRequested:false,
    allHeightsStorageChecked:false,eligibleForWitness:false,builderOutageProved:false,signingEnabled:false,...flags};
  const before={report:base,accounts,changes,events,transfers:view.transfers,
    programAndHistory:reference,pool:view.pool,issued:view.issued,deposited:view.deposited,
    withdrawn:view.withdrawn,surplus:view.surplus,walletTokens:view.walletTokens};
  const {report,full:book,select}=linked?apply(before,link(parts,end,decoded(binary,raw))):
    {report:base,full:before,select:x=>x};
  const receipt={schema:'caw/two-proof-seal/1',policy,reference,round,parent:opts.origin,
    heights,history:check.commitment,
    archive:digest(keys.map((k,i)=>[k,parts[i].length,bytes(parts[i])])),
    bodies:linked?bytes(raw):null,result:digest(['two-proof',book])};
  store.again();
  const byName=spelling=>{
    const {account,transfers}=selected(chain,end,spelling);
    const token=account.tokenId,t=timeline.byToken(token);
    const prior=fixed.standalone(spelling).selected;
    need(same(t,prior.history)&&prior.accountStorageCompared&&same(prior.checkedStorageHeights,heights),
      'selected history disagrees');
    return select({report:base,account,transfers,changes:changes.filter(m=>m.token===token),activity:t});
  };
  return {book,report,receipt,byName,binding,blockTimes:chain.headers.map(h=>BigInt(h[11]).toString())};
}

export async function read([mode,n,parent,programs,round,reference,folder,seal,...rest]){
  const m=/^(legacy|two)-(linked-)?(seal|check|all|one|page)$/.exec(mode);
  need(m&&Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated mode');
  const linked=!!m[2],job=m[3],legacy=m[1]==='legacy';
  need((job==='all'&&rest.length===2)||rest.length===Number(['all','one','page'].includes(job)),'output');
  const fresh=await restore({linked,legacy,n,parent,programs,round:pin(round),reference:pin(reference),
    folder,...(linked?{raw:one('/bodies.rlp',8<<20),binary:'/inspect'}:{})});
  if(job==='seal')put(seal,encode(fresh.receipt));
  else{
    need(one(seal,2048).equals(encode(fresh.receipt)),'seal mismatch');
    if(rest.length){
      const data=job==='all'?fresh.book:fresh.byName(selection());
      if(job==='page'){
        const {project}=await import('./reading-model.mjs');
        const {render}=await import('./reading.mjs');
        put(rest[0],render(project(fresh.book,data,fresh.binding),fresh.blockTimes));
      }else{
        const output=JSON.stringify(data).replace(/[\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,
          c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
        need(Buffer.byteLength(output)<1<<20,'output bound');
        put(rest[0],Buffer.from(output+'\n'));
        if(job==='all'&&rest.length===2)put(rest[1],encode(fresh.blockTimes));
      }
    }
  }
  return fresh.report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  read(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the original two proof heights, outside reference and private seal.');
    process.exitCode=2;
  });
}
