// Only fictional data is used. The two roles run under one process.
// In an isolated Linux test environment with only loopback:
// node interop.mjs /path/to/frozen-checkout /path/to/private_check.py
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

assert.equal(process.platform,'linux');
assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
assert.equal(process.argv.length,4);
const revision='8a90899caae23809bcbf53d13bddfd853a092549';
const base=resolve(process.argv[2],'release/sepolia/replay/block-range/logbook');
const checker=resolve(process.argv[3]);
const load=name=>import(pathToFileURL(join(base,name+'.mjs')).href);
const {encode,bytes,digest}=await load('range-reader');
const {witness}=await load('custody-witness');
const {prepareVisit,arrival,response,visitContext,bootMark,edges}=await load('transfer-visit');
const run='practice';
const session=digest('invented-round'),card=digest('invented-card');
const context=visitContext(run,revision,session,card);
const synthetic={
  summary:{
    scope:'LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY',
    through:30,heights:[20,21,23,24,27,28,30],receipts:30,names:2,posts:4,
    fundedWriterTransfers:3,positiveFiveComponentTransfers:2,
    checkedSlots:[37,37,40,40,40,40,43],selectorToProvider:false,
    independentCustody:false,transactionReplay:false,release:false
  },
  compare:nonce=>digest(['fictional-only',nonce])
};
const pair=['a','b'].map(side=>{
  const boot=bootMark(context,'fictional shared boot');
  const pre=prepareVisit(side,context,digest(['invented-data',side]),
    digest(['invented-inventory',side]),boot,synthetic);
  return arrival(run,pre,boot);
});
const pins=pair.map(x=>bytes(encode(x.pre)));
const lines=[session,card,...pins].map(x=>x+'\n');
const receipt=bytes(Buffer.from(lines.join('')))+'\n';
const root=mkdtempSync('/dev/shm/caw-interoperability-');
const put=(dir,file,data)=>{
  writeFileSync(join(dir,file),data,{mode:0o600,flag:'wx'});
  return join(dir,file);
};
const sub=(dir,name)=>{
  const p=join(dir,name);
  mkdirSync(p,{mode:0o700});
  return p;
};
try{
  const log=sub(root,'log');
  let pin='-',now=1800000000000;
  function step(name,...fields){
    const result=witness([name,log,pin,'100',...fields],()=>now+=1000,edges);
    pin=result.nextPin??result.finalPin;
    return result;
  }
  const arrivals=pair.map((x,i)=>put(root,'return'+i,encode(x)));
  step('lock',run,revision,edges,session,card,...pins,'both-before-restart',...arrivals);
  step('arm',run);
  step('stopped',run);
  const {challenge,nextPin:issued}=step('issue');
  const answers=pair.map(x=>response(x,challenge,synthetic));
  const reports=answers.map((x,i)=>put(root,'reply'+i,encode(x)));
  const {finalPin}=step('review',...reports);
  const result=witness(['audit',log,finalPin]);
  assert(result.practice && result.postCutoffAnswersMatched && !result.independentCustody && !result.release);
  for(const [i,x] of pair.entries()){
    const home=sub(root,'test'+i),dest=sub(home,'log');
    for(const file of ['lock.json','arm.json','stopped.json','issue.json','review.json']){
      put(dest,file,readFileSync(join(log,file)));
    }
    ['session','card.pin','A0','B0'].forEach((n,j)=>put(home,n,lines[j]));
    for(const key of ['both.pin','ack'])put(home,key,receipt);
    put(home,'keep',pins[i]+'\n');
    put(home,'before',encode(x.pre));
    put(home,'arrival',encode(x));
    put(home,'issued.pin',issued+'\n');
    put(home,'final.pin',finalPin+'\n');
    const answer=put(home,'answer',encode(answers[i]));
    function check(code,prefix){
      const out=spawnSync('python3',['-I','-B',checker],{cwd:home,encoding:'utf8',timeout:5000});
      assert.equal(out.status,code);
      assert.equal(out.stderr,'');
      assert(out.stdout.startsWith(prefix));
    }
    check(0,'PRACTICE ONLY.');
    // Keep the complete matching witness log but substitute a different local answer.
    writeFileSync(answer,encode(answers[1-i]),{flag:'r+'});
    check(2,'INCONCLUSIVE.');
  }
  console.log('Practice only. Both fictional sides matched and both swapped answers stopped.');
}finally{
  if(/^\/dev\/shm\/caw-interoperability-[a-zA-Z0-9]{6}$/.test(root))rmSync(root,{recursive:true});
}
