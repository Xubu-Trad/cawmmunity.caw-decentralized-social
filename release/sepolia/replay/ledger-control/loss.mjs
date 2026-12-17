// Read-only paired controls. Only the aggregate leaves this process.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {inspectPair} from './matched.mjs';
import {pair} from './samples.mjs';
import {plain,inventory} from './read.mjs';
import {restore} from './restore.mjs';
import {profile,baseLedger,ethereumLedger,profileKeys,l1Keys,l2Keys} from './pins.mjs';

const [dir,engine,...extra]=process.argv.slice(2);
assert(dir&&engine&&!extra.length);
const get=(n,k)=>plain(join(dir,n,k+'.json'));
const names=['1','2','3'];
const facts=[];
for(const n of names){
  const {report,records}=inspectPair(n,k=>get(n,k),engine);
  const count=f=>records.filter(f).length;
  const positive=r=>BigInt(r.base.units)>0n;
  facts.push({observation:n,digest:report.sha256OfCheckedSlotPairs,profiles:records.length,
    positive:count(positive),positiveWithSameNameAndHolder:count(r=>positive(r)&&r.sameName&&r.sameOwner),
    positiveWithoutName:count(r=>positive(r)&&!r.mirror),
    positiveWithoutHolder:count(r=>positive(r)&&BigInt(r.ledgerHolder)===0n),
    conflictingNonemptyName:count(r=>r.mirror&&!r.sameName),
    conflictingNonemptyHolder:count(r=>BigInt(r.ledgerHolder)!==0n&&!r.sameOwner)});
}
const [L,B]=pair('1');
const [laterL,laterB]=pair('2');
const failures=[];
const refuse=(label,f)=>{assert.throws(f,label);failures.push(label)};
const noSlots=p=>({...p,storageProof:[]});
const anchor=get('1','pn-profile-0'),mirror=get('1','ba-mirror-0');
const baseline=inspectPair('1',k=>get('1',k),engine);
const source=get('2','te-profile-0');
const keys=profileKeys.slice(0,18);
const restoreMissing=key=>{
  if(key==='pn-profile-0')return restore(noSlots(anchor),L.root,source,laterL.root,profile,keys);
  if(key==='te-profile-0')
    return restore(noSlots(get('1',key)),L.root,get('2','pn-profile-0'),laterL.root,profile,keys);
  if(key==='pn-ledger-0'||key==='te-ledger-0'){
    const origin=key.startsWith('pn')?'te':'pn';
    return restore(noSlots(get('1',key)),L.root,get('2',origin+'-ledger-0'),laterL.root,ethereumLedger,l1Keys);
  }
  if(key==='ba-mirror-0')
    return restore(noSlots(mirror),B.root,get('2',key),laterB.root,baseLedger,l2Keys.slice(0,20));
  return get('1',key);
};
const damaged=new Set(['pn-profile-0','te-profile-0','pn-ledger-0','te-ledger-0','ba-mirror-0']);
refuse('missing storage batch',()=>inspectPair('1',k=>damaged.has(k)?noSlots(get('1',k)):get('1',k),engine));
refuse('missing Base proof',()=>inspectPair('1',k=>k==='ba-mirror-0'?undefined:get('1',k),engine));
refuse('mismatched header',()=>inspectPair('1',k=>get(k==='bp-header'?'2':'1',k),engine));
refuse('later parent',()=>inspectPair('1',k=>get(k==='base-parent'?'3':'1',k),engine));
refuse('whole later proof',()=>inspectPair('1',k=>get(k==='pn-profile-0'?'2':'1',k),engine));
refuse('same observation',()=>restore(noSlots(anchor),L.root,anchor,L.root,profile,keys));
refuse('unrelated target',()=>restore(noSlots(mirror),L.root,source,laterL.root,profile,keys));
refuse('wrong donor height',()=>restore(noSlots(anchor),L.root,source,pair('3')[0].root,profile,keys));
refuse('changed account path',()=>restore({...noSlots(anchor),accountProof:[]},L.root,source,laterL.root,profile,keys));
refuse('reordered requests',()=>restore(noSlots(anchor),L.root,source,laterL.root,profile,[...keys].reverse()));
const changed=structuredClone(source);
changed.storageProof[0].value='0x0';
refuse('wrong storage value',()=>restore(noSlots(anchor),L.root,changed,laterL.root,profile,keys));
assert.deepEqual(inspectPair('1',restoreMissing,engine),baseline);

// The second implementation must reject the changed and mistimed headers
// independently even if the JavaScript pre-check is deliberately omitted.
function first(i){
  const alias={'ethereum-header':'pn-header','base-header':'ba-header','second-header':'bp-header'};
  return get('1',alias[i]??i.replace('ethereum-range','pn-profile').replace('ledger-range','pn-ledger').replace('base-range','ba-mirror'));
}
const {headers,proofs}=inventory(first,L,B,get('1','base-parent'));
const input={headers,proofs};
const run=(v,flags)=>spawnSync(engine,flags,{input:JSON.stringify(v),timeout:20000,
  killSignal:'SIGKILL',encoding:'utf8',maxBuffer:4096,env:{}});
const normal=['--matched',L.hash,B.hash];
assert.equal(run(input,normal).stdout,baseline.report.sha256OfCheckedSlotPairs+'\n');
function rejectGo(label,mutate,flags=normal){
  const v=structuredClone(input);
  mutate(v);
  const out=run(v,flags);
  assert.equal(out.status,1);
  assert.equal(out.stdout,'');
  assert.match(out.stderr,/^INCOMPLETE/);
  failures.push('Geth / '+label);
}
rejectGo('old policy',()=>{},[]);
rejectGo('other selected block',()=>{},['--matched',laterL.hash,B.hash]);
rejectGo('unrelated parent',v=>{v.headers[3]=get('2','base-parent')});
rejectGo('missing batch',v=>v.proofs.pop());
rejectGo('missing path',v=>v.proofs[0].accountProof.pop());
rejectGo('claimed value',v=>{v.proofs[0].storageProof[0].value='0x0'});
rejectGo('other header time',v=>{v.headers[1].timestamp='0x1'});
console.log(JSON.stringify({scope:'HISTORICAL_COMPARISON_ONLY',facts,
  refused:failures.length,failures,restoredBatches:damaged.size,restoredValues:2*(18+79)+20,
  localChangesOnly:true,baseFinalityVerified:false,independentCommunityCawCustody:false},null,2));
