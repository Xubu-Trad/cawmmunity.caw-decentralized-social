// Public invented data only. Extra test for the real Linux room and CLI.
// One host simulates loss by provisioning fresh inputs and isolated readers.
// Each one sees the source files and independently supplied pins only.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,readdirSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {networkInterfaces} from 'node:os';
import {fileURLToPath} from 'node:url';
import {rawData} from './custody-archive-fixture.mjs';
import {exercise} from './range-drill.mjs';
import {names,put,bytes} from './range-reader.mjs';
import {stages} from './range-pair.mjs';

const cli=fileURLToPath(new URL('replacement-journal.mjs',import.meta.url));
function call(args,input='',bad=false){
  const p=spawnSync(process.execPath,[cli,...args],{input,encoding:'utf8',
    env:{PATH:process.env.PATH},timeout:300000,killSignal:'SIGKILL',maxBuffer:8192});
  assert(!p.signal&&!p.error);
  assert(!/(?:mist|fern|[a-f0-9]{32}|0x[a-f0-9]{8})/i.test(p.stdout+p.stderr),'private result');
  if(bad){
    assert(p.status===2&&!p.stdout&&p.stderr.startsWith('INCOMPLETE.'));
    return;
  }
  assert(p.status===0&&!p.stderr);
  const r=JSON.parse(p.stdout);
  assert(r.event===args[0]&&r.practice&&!r.independentCustody&&!r.signingEnabled&&
    r.sameRecordedAnswers===(r.event==='restore'));
}
function beforeArrival(h,side){
  put(h('w','kept-'+side),Buffer.from(bytes(readFileSync(h(side,'receipt')))));
}
async function replacement(h){
  const directory=(...p)=>{const d=join(...p);mkdirSync(d,{mode:0o700});return d};
  const control=directory(h('control')),dest=directory(h('cold'));
  const w=n=>h('w',n);
  const entry=['practice','a'.repeat(40),'12',w('round'),w('ref'),...stages.map(k=>w(k+'.pin'))];
  const values=['witness','a','b'].map(side=>{
    const out=join(control,side);
    const parts=side==='witness'?[w('compare.json')]:[w('freeze.json'),h(side,'station','opening.json')];
    call([side,...entry,...parts,out]);
    return out;
  });
  const copy=(p,q)=>{const out=join(dest,q);put(out,readFileSync(p));return out};
  const args=['restore',...entry.slice(0,3),...entry.slice(3).map((p,i)=>copy(p,'input-'+i)),
    ...values.map((p,i)=>copy(p,'comparison-'+i)),copy(h('b','parent'),'parent'),copy(h('b','programs'),'roles')];
  const archive=directory(dest,'ordinary');
  for(const n of names)put(join(archive,n),readFileSync(h('b','source','ordinary',n)));
  // The small digest was kept before arrival. Neither the old receipt
  // nor the earlier answers are copied to this directory.
  const old=copy(w('kept-b'),'held');
  args.push(archive,old);
  const bad=join(dest,'wrong');put(bad,Buffer.from('f'.repeat(64)));
  assert.equal(args.length,19);
  let i=0;
  const attempt=(inputs,who)=>{
    const out=directory(dest,'failed-'+i++);
    call([...inputs,out],who+'\n',true);
    assert(!existsSync(join(out,'private.html')));
    return out;
  };
  assert(!existsSync(join(attempt(args.with(18,bad),'mist'),'selected')));
  assert(!readdirSync(attempt(args.with(12,args[13]),'mist')).length);
  attempt(args.with(13,bad),'mist');
  attempt(args,'fern');
  const out=directory(dest,'read');
  call([...args,out],'mist\n');
  const html=readFileSync(join(out,'private.html'),'utf8');
  const view=JSON.parse(Buffer.from(html.match(/<template id="view">([^<]+)/)[1],'base64'));
  assert(view.reopenedComparison&&view.reopenedPractice&&view.blocks===12&&view.receipts===17);
  assert.equal(view.actions[0].recipientAtAction,view.posts[0].originalWriter);
  assert.notEqual(view.actions[0].recipientAtAction,view.owner);
  assert.equal(view.actions[0].recipientNow,view.owner);
  const other=directory(dest,'from-a');
  for(const n of names)put(join(other,n),readFileSync(h('a','source','ordinary',n)));
  const out2=directory(dest,'second-read');
  call([...args.with(17,other).with(18,copy(w('kept-a'),'held-a')),out2],'mist\n');
  assert.equal(html,readFileSync(join(out2,'private.html'),'utf8'));
  return {oldStationInputs:0,matchedPrivateValues:3,lossControls:i,
    restoredJournal:true,matchingRestorations:2};
}
try{
  process.umask(0o077);
  assert(process.argv.length===4&&process.platform==='linux'&&
    Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const r=await exercise(rawData('example'),resolve(process.argv[2]),resolve(process.argv[3]),null,replacement,beforeArrival);
  console.log(JSON.stringify(r,null,2));
}catch{
  console.error('INCOMPLETE. Check the invented example, both readers and private Linux rooms.');
  process.exitCode=2;
}
