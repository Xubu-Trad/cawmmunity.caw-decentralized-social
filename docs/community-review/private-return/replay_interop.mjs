// Isolated practice only. All files, pins, clocks and responses come from
// one process. No observation, participant, reference or outage is genuine.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {constants,closeSync,mkdirSync,mkdtempDisposableSync,openSync,
  readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fictional} from './replay-example.mjs';

assert.equal(process.platform,'linux');
assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
const countCalls=process.argv.length===5&&process.argv[3]==='--witness-record'&&process.argv[4]==='--privacy-test';
assert(countCalls||process.argv.length===3||process.argv.length===4&&['--second-ledger','--post-ids','--witness-record'].includes(process.argv[3]));
const secondLedger=process.argv.length===4;
const postIds=process.argv[3]==='--post-ids';
const separate=process.argv[3]==='--witness-record';
const revision='8a90899caae23809bcbf53d13bddfd853a092549';
const checkout=resolve(process.argv[2]);
const base=resolve(checkout,'release/sepolia/replay/block-range/logbook');
const load=name=>import(pathToFileURL(join(base,name+'.mjs')).href);
const {encode,bytes,digest,names,limits,commitment}=await load('range-reader');
const {witness}=await load('custody-witness');
const {prepareVisit,arrival,response,visitContext,bootMark,edges}=await load('transfer-visit');
const put=(dir,key,data)=>{
  const file=join(dir,key);
  writeFileSync(file,data,{mode:0o600,flag:'wx'});
  return file;
};
const sub=(dir,name)=>{
  const folder=join(dir,name);
  mkdirSync(folder,{mode:0o700});
  return folder;
};
const tag='caw/local-funded-edges/1',run='practice';
const heights=[20,21,23,24,27,28,30], counts=[37,37,40,40,40,40,43];
const refs=['session','card.pin','original.pin','inventory.pin','keep','both.pin','issued.pin','final.pin'];
const onDisk=x=>Buffer.from(x+'\n');
const tmp=mkdtempDisposableSync('/dev/shm/caw-verified-example-');
const audit=countCalls?(await import('./private_counts.mjs')).measure(tmp.path,'witness'):null;
const runReader=audit?.run??spawnSync;
const fixed=label=>digest(['local test',label]);
const hash=(...v)=>digest([tag,...v]);
const shorten=b=>Buffer.from(b.toString('utf8').trimEnd().split('\n').slice(1).join('\n')+'\n');
const count={matched:0,stopped:0,retainedOnly:0};

function build(id,sample,change='',clockOffset=0){
  const root=sub(tmp.path,id),log=sub(root,'log');
  const session=fixed('session');
  let card=sample.inputs.card;
  if(change==='conflict'){
    const c=JSON.parse(card);
    const cfg=limits('20',c.origin.slice(2),c.roles);
    const tip=fixed('other branch'),round=c.first[2];
    c.first=[20,tip,round,commitment({...cfg,tip:'0x'+tip},round)];
    card=encode(c);
  }
  const outside=bytes(card),context=visitContext(run,revision,session,outside);
  const raw=[...sample.inputs.ordinary],extra=new Map(sample.earlier);
  const index=names.indexOf(change);
  if(index===0)raw[0]=encode('0x1');
  if(index>0)raw[index]=shorten(raw[index]);
  if(extra.has(change))extra.set(change,shorten(extra.get(change)));
  // Rebuild the *file* receipts around each changed example. A checksum-only
  // test should agree with these new bytes. Replay must still refuse.
  const inventoryRows=names.map((f,i)=>[f,raw[i].length,bytes(raw[i])]);
  const header=JSON.parse(sample.inputs.original);
  header.backup=digest(['caw/held-range/1',inventoryRows]);
  if(change==='result')header.result=fixed('wrong result');
  const original=encode(header),orig=bytes(original);
  const s=JSON.parse(sample.inventory);
  s.scope=hash('recording',outside,orig,heights);
  s.inventory=[...extra].map(([h,v])=>[h,v.length,bytes(v)]);
  if(change==='compared')s.compared=fixed('wrong comparison');
  const supplement=encode(s),inv=bytes(supplement);
  if(!change){
    assert(original.equals(sample.inputs.original));
    assert(supplement.equals(sample.inventory));
  }
  const summary={scope:'LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY',through:30,
    heights,receipts:30,names:2,posts:4,fundedWriterTransfers:3,positiveFiveComponentTransfers:2,
    checkedSlots:counts,selectorToProvider:false,independentCustody:false,transactionReplay:false,release:false};
  const model={summary,compare:nonce=>hash('private comparison',nonce,s.compared)};
  const sides=['a','b'].map(side=>{
    const holder=sub(root,'fiction-'+side),retained=sub(root,'retained-'+side);
    const ordinary=sub(holder,'ordinary'),earlier=sub(holder,'earlier');
    for(const [i,key] of names.entries())put(ordinary,key,raw[i]);
    for(const [h,blob] of extra)put(earlier,'slots-'+h+'.ndjson',blob);
    for(const [name,value] of [['card',card],['original',original],['inventory',supplement]]){
      put(holder,name,value);
      put(holder,name+'.pin',onDisk(bytes(value)));
    }
    const boot=bootMark(context,'fictional single operator');
    const pre=prepareVisit(side,context,orig,inv,boot,model);
    const item=arrival(run,pre,boot);
    return {holder,retained,item,prior:bytes(encode(pre))};
  });
  const pins=sides.map(s=>s.prior);
  const lines=[session,outside,...pins].map(onDisk);
  const both=onDisk(bytes(Buffer.concat(lines)));
  if(separate){
    const source=sub(root,'observation');
    put(source,'card.pin',onDisk(outside));
    for(const [i,side] of sides.entries()){
      side.source=source;
      side.later=sub(root,'later-'+i);
      // Keep the six early values separate and complete before any witness
      // step. This directory receives no writes after this point.
      const early=[lines[0],lines[1],onDisk(orig),onDisk(inv),onDisk(pins[i]),both];
      for(const [j,data] of early.entries())put(side.retained,refs[j],data);
    }
  }
  const inputs=sides.map((s,i)=>put(root,'return'+i,encode(s.item)));
  let prev='-',now=1800000000000+clockOffset;
  function step(name,...fields){
    const result=witness([name,log,prev,'100',...fields],()=>now+=1000,edges);
    prev=result.nextPin??result.finalPin;
    return result;
  }
  step('lock',run,revision,edges,session,outside,...pins,'both-before-restart',...inputs);
  step('arm',run);
  step('stopped',run);
  const {challenge,nextPin:issued}=step('issue');
  const answers=sides.map(s=>response(s.item,challenge,model));
  const replies=answers.map((x,i)=>put(root,'answer'+i,encode(x)));
  const {finalPin}=step('review',...replies);
  const result=witness(['audit',log,finalPin]);
  assert(result.practice&&!result.independentCustody&&!result.release);
  for(const [i,{holder,retained,item}] of sides.entries()){
    const dest=sub(holder,'log');
    for(const name of readdirSync(log))put(dest,name,readFileSync(join(log,name)));
    ['session','card.pin','A0','B0'].forEach((name,j)=>{
      if(name!=='card.pin')put(holder,name,lines[j]);
    });
    for(const name of ['both.pin','ack'])put(holder,name,both);
    put(holder,'keep',onDisk(pins[i]));
    put(holder,'before',encode(item.pre));
    put(holder,'arrival',encode(item));
    put(holder,'issued.pin',onDisk(issued));
    put(holder,'final.pin',onDisk(finalPin));
    put(holder,'answer',encode(answers[i]));
    // These folders all originate here. Even in the separated test they
    // cannot establish custody or origin. The byte-only negative controls
    // still require the old eight-value directory.
    if(separate){
      const side=sides[i];
      put(side.later,'issued.pin',onDisk(issued));
      put(side.later,'final.pin',onDisk(finalPin));
      if(change)side.combined=sub(root,'all-'+i);
    }
    if(!separate||change){
      const target=separate?sides[i].combined:retained;
      for(const key of refs)put(target,key,readFileSync(join(holder,key)));
    }
  }
  return sides;
}

function check({holder,retained,source:observation,later,combined},ok,byteOnly=false,source=checkout,mode='--witness-record'){
  const dir=separate&&byteOnly?combined:retained;
  const open=d=>openSync(d,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
  const fd=dir?open(dir):null;
  let separateFd,laterFd;
  try{
    if(separate&&!byteOnly){
      if(observation)separateFd=open(observation);
      if(later)laterFd=open(later);
    }
    const file=join(import.meta.dirname,byteOnly?'archive_check.py':separate?'check_separate.py':secondLedger?'cross_check.py':'replay_check.py');
    const args=['-I','-B',file,...(byteOnly?[]:[source])];
    if(postIds&&!byteOnly)args.push('--post-ids');
    if(separate&&!byteOnly)args.push(mode);
    const result=runReader('python3',args,{cwd:holder,encoding:'utf8',timeout:75000,
      stdio:['ignore','pipe','pipe',fd??'ignore',separateFd??'ignore',laterFd??'ignore']});
    assert.equal(result.status,ok?0:2);
    assert.equal(result.stderr,'');
    const wanted=byteOnly?'PRACTICE ONLY. Eleven file digests match retained records. No replay, custody or outage proved.\n':
      separate?'PRACTICE RECORD ONLY. Proofs, two ledgers and four post IDs agree. Original save unconfirmed. No origin, custody, witness, outage or finality proved.\n':
      postIds?'PRACTICE ONLY. Proof replay, two local ledgers and all four post IDs agree. No custody, outage or public finality proved.\n':
      secondLedger?'PRACTICE ONLY. Proof replay and two local ledgers agree. No custody, outage or public finality proved.\n':
      'PRACTICE ONLY. Files and reconstructed history agree. No custody, outage or public finality proved.\n';
    assert.equal(result.stdout,ok?wanted:'INCONCLUSIVE. Keep records local. Stop and review privately.\n');
    if(byteOnly)count.retainedOnly++;
    else if(ok)count.matched++;
    else count.stopped++;
  }finally{
    if(fd!==null)closeSync(fd);
    if(separateFd!==undefined)closeSync(separateFd);
    if(laterFd!==undefined)closeSync(laterFd);
  }
}

try{
  const first=await fictional(checkout),[a,b]=build('one',first);
  check(a,true);
  check(b,true);
  const second=await fictional(checkout,'b'),[other]=build('two',second);
  check(other,true);
  // A reassignment changes the last holder without changing the amounts.
  // These fixed fictional names occur only in this public fixture.
  const left=first.page(()=>'mist').view,right=second.page(()=>'mist').view;
  assert.notEqual(left.owner,right.owner);
  for(const key of ['credit','stake','direct','rewards','pending'])
    assert.deepEqual(left.checkpoints.map(c=>c[key]),right.checkpoints.map(c=>c[key]));
  assert(left.posts.some(p=>p.originalWriter!==p.currentHolder));
  assert(left.actions.some(a=>a.recipientAtAction&&a.recipientAtAction!==a.recipientNow));
  check({...a,retained:b.retained},false);
  check({...other,retained:a.retained},false);
  check({...a,retained:null},false);
  check({...a,retained:a.holder},false);
  check(a,false,false,sub(tmp.path,'wrong-reader'));
  let n=0;
  for(const damage of [...names,...heights.slice(0,-1),'conflict','result','compared']){
    const [changed]=build('damage-'+(++n),first,damage);
    check(changed,true,true);
    check(changed,false);
  }
  check(a,true);
  assert.deepEqual(count,{matched:4,stopped:19,retainedOnly:14});
  if(separate){
    // Each alternative already passed against its own references. Keep all
    // eight local values intact but exchange only the separate observation.
    check({...other,source:a.source},false);
    check({...a,source:other.source},false);
    check({...a,source:a.retained},false);
    check({...a,source:a.holder},false);
    check({...a,source:null},false);
    check(a,false,false,checkout,'--archive-only');
    check({...a,later:null},false);
    check({...a,later:a.retained},false);
    check({...a,later:a.source},false);
    // Same history and all six prior bytes, different issued challenge.
    const [repeat]=build('again',first,'',15000);
    for(const k of refs.slice(0,6))
      assert(readFileSync(join(a.retained,k)).equals(readFileSync(join(repeat.retained,k))));
    for(const k of refs.slice(6))
      assert(!readFileSync(join(a.later,k)).equals(readFileSync(join(repeat.later,k))));
    check(repeat,true);
    check({...a,later:repeat.later},false);
    check({...repeat,later:a.later},false);
    check(a,true);
    assert.deepEqual(count,{matched:6,stopped:30,retainedOnly:14});
    audit?.report();
    console.log('Synthetic witness records only. Six matches, thirty stops including fourteen byte-only matches.');
  }else{
    console.log('Synthetic checks only. Four matched replays, nineteen stops including fourteen byte-only matches.');
  }
}finally{
  tmp.remove();
}
