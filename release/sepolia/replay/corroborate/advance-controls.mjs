// Reopen two independent generations of evidence. No networking, even for
// the tests with a substituted source. Only private temporary files change.
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {advance} from './advance.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';

const [source,history,prior,pin,next,latest,...extra]=process.argv.slice(2);
assert(latest&&!extra.length);
const args=['verify',source,history,prior,pin,next,latest];
const rechecked=await advance(args);
assert(rechecked.scope==='HISTORICAL_ONLY'&&rechecked.latestFingerprint===latest);
const [first,last]=rechecked.chain;
assert(last.prior.root===first.signedRoot&&last.prior.slot===first.signedSlot);
const passed=[];
async function reject(title,params,why) {
  await assert.rejects(advance(params),why,title);
  passed.push(title);
}
const bit=s=>s.slice(0,-1)+(s.endsWith('0')?'1':'0');
const tmp=mkdtempSync(join(tmpdir(),'advance-cases-'));
try{
  const f=join(tmp,'choice.json');
  const initial=decode(snapshot(join(next,'choice.json'),4096));
  const write=x=>writeFileSync(f,JSON.stringify(x)+'\n',{mode:0o600});
  const temp=args.with(5,tmp);
  await reject('repeated observation',args.with(6,pin),/distinct outside pin/);
  await reject('omitted previous pin',args.filter((_,i)=>i!==4),/advances/);
  await reject('incomplete outside pin',args.with(6,latest.slice(1)),/distinct outside pin/);
  await reject('wrong original pin',args.with(4,bit(pin)),/separate fingerprint/);
  await reject('wrong last pin',args.with(6,bit(latest)),/separate fingerprint/);
  await reject('inverted generations',['verify',source,history,join(next,'checkpoint'),latest,prior,pin],/operator policy/);
  await reject('new trusted point selected by bundle',args.with(1,join(next,'choice.json')),/operator policy/);
  const bad=structuredClone(initial);
  bad.authorities[0].spkiSha256=bit(bad.authorities[0].spkiSha256);
  write(bad);
  await reject('substituted service pin',temp,/wrong derived choice/);
  write({...initial,root:bit(initial.root)});
  await reject('substituted previous beacon',temp,/wrong derived choice/);
  write({...initial,child:initial.child+1});
  await reject('alternate ancestry height',temp,/wrong derived choice/);
  write(initial);
  mkdirSync(join(tmp,'checkpoint'));
  writeFileSync(join(tmp,'checkpoint','report.json'),JSON.stringify(rechecked));
  await reject('report without raw evidence',temp,/ENOENT/);
  writeFileSync(join(tmp,'checkpoint','witness.json'),snapshot(join(prior,'witness.json'),3<<20));
  await reject('older witness replaces successor',temp,/separate fingerprint/);
  console.log(JSON.stringify({schema:rechecked.schema,offline:true,base:pin,latest,
    passed:passed.length,controls:passed},null,2));
}finally{rmSync(tmp,{recursive:true,force:true})}
