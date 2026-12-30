// Invented metadata and inert bytes only. Nothing in this test is an EVM
// proof. Exercise interoperability with the fixed range, visit and witness
// routines. The two perspectives are produced here by ONE process.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {constants, chmodSync, closeSync, linkSync, mkdirSync, mkdtempDisposableSync,
  openSync, readFileSync, readdirSync, renameSync, symlinkSync, truncateSync,
  unlinkSync, writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

assert.equal(process.platform,'linux');
assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
assert.equal(process.argv.length,3);
const revision='8a90899caae23809bcbf53d13bddfd853a092549';
const base=resolve(process.argv[2],'release/sepolia/replay/block-range/logbook');
const load=name=>import(pathToFileURL(join(base,name+'.mjs')).href);
const {encode,bytes,digest,names,limits,commitment}=await load('range-reader');
const {witness}=await load('custody-witness');
const {prepareVisit,arrival,response,visitContext,bootMark,edges}=await load('transfer-visit');
const tmp=mkdtempDisposableSync('/dev/shm/caw-archive-test-');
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
const proofFiles=heights.slice(0,-1).map(i=>'slots-'+i+'.ndjson');
const originalFiles=names.map(f=>join('ordinary',f));
const earlierFiles=proofFiles.map(f=>join('earlier',f));
const rawFiles=[...originalFiles,...earlierFiles];
assert.equal(rawFiles.length,11);
const onDisk=(label)=>Buffer.from(label+'\n');
const hash=(...parts)=>digest([tag,...parts]);
let positives=0,refusals=0,priorChecks=0;
const claims='PRACTICE ONLY. Eleven file digests match retained records. No replay, custody or outage proved.\n';
const stopped='INCONCLUSIVE. Keep records local. Stop and review privately.\n';

function build(id,variation='',change=''){
  const root=sub(tmp.path,id),log=sub(root,'log');
  const fixed=(...parts)=>digest(['example',variation,...parts]);
  const session=fixed('session'),origin=fixed('origin');
  const roles=[0,1,2,3].map(i=>['0x'+fixed('role',i).slice(0,40),'0x'+fixed('code',i)]);
  function point(n){
    const tip=fixed('tip',n),round=fixed('round',n);
    const settings=limits(String(n),origin,roles);
    const ref=commitment({...settings,tip:'0x'+tip},round);
    return [n,tip,round,ref];
  }
  const first=point(20),last=point(30);
  if(change==='point')first[3]=fixed('other point');
  const card=encode({schema:tag,origin:'0x'+origin,roles,first,last});
  const outside=bytes(card),context=visitContext(run,revision,session,outside);
  const compared=fixed('placeholder comparison');
  const summary={scope:'LOCAL_FUNDED_TRANSFER_BOUNDARIES_ONLY',through:30,
    heights,receipts:30,names:2,posts:4,fundedWriterTransfers:3,positiveFiveComponentTransfers:2,
    checkedSlots:counts,selectorToProvider:false,independentCustody:false,transactionReplay:false,release:false};
  const local=(wrong=false)=>({summary,compare:n=>hash('private comparison',n,wrong?fixed('other answer'):compared)});
  const sides=['a','b'].map(side=>{
    const holder=sub(root,'fiction-'+side),retained=sub(root,'retained-'+side);
    const ordinary=sub(holder,'ordinary'),earlier=sub(holder,'earlier');
    function part(dir,name,key,raw){
      put(dir,name,raw);
      return [key,raw.length,bytes(raw)];
    }
    // Non-account placeholders. Do not substitute any real archive or name.
    const space=change==='resealed'?70002:70001;
    const five=names.map((name,i)=>part(ordinary,name,name,i===0?encode('0xaa36a7'):
      encode({fixture:fixed('ordinary',i),padding:' '.repeat(i===1?space:2)})));
    const six=proofFiles.map((name,i)=>part(earlier,name,heights[i],encode({fixture:fixed('earlier',i)})));
    const backup=digest(['caw/held-range/1',five]);
    const original=encode({schema:'caw/local-range-receipt/1',
      reference:change==='terminal'?fixed('other'):last[3],backup,result:fixed('placeholder result')});
    const orig=bytes(original),scope=hash('recording',outside,orig,heights);
    const supplement=encode({schema:tag,scope:change==='scope'?fixed('other'):scope,
      inventory:change==='order'?[...six].reverse():six,
      counts:change==='slots'?[...counts.slice(0,-1),40]:counts,compared});
    const inv=bytes(supplement);
    for(const [name,value] of [['card',card],['original',original],['inventory',supplement]]){
      put(holder,name,value);
      put(holder,name+'.pin',onDisk(bytes(value)));
    }
    const boot=bootMark(context,'fictional single operator');
    const pre=prepareVisit(side,context,change==='binding'?fixed('different'):orig,
      inv,boot,local(change==='opening'));
    const item=arrival(run,pre,boot);
    return {holder,retained,item,prior:bytes(encode(pre))};
  });
  const pins=sides.map(s=>s.prior);
  const lines=[session,outside,...pins].map(onDisk);
  const both=onDisk(bytes(Buffer.concat(lines)));
  const inputs=sides.map((s,i)=>put(root,'return'+i,encode(s.item)));
  let prev='-',now=1800000000000;
  function step(name,...fields){
    const result=witness([name,log,prev,'100',...fields],()=>now+=1000,edges);
    prev=result.nextPin??result.finalPin;
    return result;
  }
  step('lock',run,revision,edges,session,outside,...pins,'both-before-restart',...inputs);
  step('arm',run);
  step('stopped',run);
  const {challenge,nextPin:issued}=step('issue');
  const answers=sides.map(s=>response(s.item,challenge,local(change==='answer')));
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
    // A second directory simulates a previously saved reference. Both
    // folders originate here. It is not separate custody or authentication.
    for(const key of refs)put(retained,key,readFileSync(join(holder,key)));
  }
  return sides;
}

function check({holder,retained},ok,old=false){
  const fd=retained?openSync(retained,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW):null;
  try{
    const target=join(import.meta.dirname,old?'private_check.py':'archive_check.py');
    const result=spawnSync('python3',['-I','-B',target],{cwd:holder,encoding:'utf8',timeout:6000,
      stdio:['ignore','pipe','pipe',fd??'ignore']});
    assert.equal(result.status,ok?0:2);
    assert.equal(result.stderr,'');
    assert.equal(result.stdout,old?'PRACTICE ONLY. Local records agree. No custody, identity, outage or recovery proved.\n':
      ok?claims:stopped);
    if(old)priorChecks++;
    else if(ok)positives++;
    else refusals++;
  }finally{if(fd!==null)closeSync(fd)}
}

function temporarily(path,mutation,checkOnce){
  const original=readFileSync(path);
  try{mutation(path,Buffer.from(original));checkOnce()}
  finally{
    try{unlinkSync(path)}catch(e){if(e.code!=='ENOENT')throw e}
    writeFileSync(path,original,{mode:0o600,flag:'wx'});
    assert(readFileSync(path).equals(original));
  }
}

try{
  const [a,b]=build('complete');
  const [other]=build('replacement','different');
  const [later]=build('second-challenge');
  const [resealed]=build('new-copy','','resealed');
  for(const x of [a,b,other,later,resealed])check(x,true);
  check({...a,retained:null},false);
  check({...a,retained:a.holder},false);
  check({...a,retained:b.retained},false);
  check({...other,retained:a.retained},false);
  // Same session and outside card. Re-sealing a changed ordinary file and
  // regenerating the whole internally consistent log cannot replace old pins.
  for(const key of ['session','card.pin']){
    assert(readFileSync(join(a.retained,key)).equals(readFileSync(join(resealed.retained,key))));
  }
  assert(!readFileSync(join(a.retained,'original.pin')).equals(readFileSync(join(resealed.retained,'original.pin'))));
  check({...resealed,retained:a.retained},false);
  for(const key of refs.slice(0,6)){
    assert(readFileSync(join(a.retained,key)).equals(readFileSync(join(later.retained,key))));
  }
  check({...later,retained:a.retained},false);
  for(const [i,key] of rawFiles.entries()){
    const p=join(a.holder,key);
    temporarily(p,unlinkSync,()=>{
      if(i===0)check(a,true,true);
      check(a,false);
    });
    temporarily(p,(file,data)=>{
      data[data.length-1]^=1;
      writeFileSync(file,data);
    },()=>check(a,false));
  }
  check(a,true);
  for(const key of refs){
    const p=join(a.retained,key);
    temporarily(p,unlinkSync,()=>check(a,false));
    temporarily(p,file=>writeFileSync(file,onDisk(digest(['changed',key]))),()=>check(a,false));
  }
  check(a,true);
  for(const key of ['card','original','inventory','original.pin','inventory.pin']){
    temporarily(join(a.holder,key),file=>writeFileSync(file,'fiction only'),()=>check(a,false));
  }
  check(a,true);
  for(const change of ['point','terminal','scope','order','slots','binding','opening','answer']){
    const [sample]=build('wrong-'+change,'',change);
    check(sample,true,true);
    check(sample,false);
  }
  const p=join(a.holder,rawFiles[1]),backup=join(a.holder,'temporary');
  renameSync(p,backup);
  symlinkSync(backup,p);
  check(a,false);
  unlinkSync(p);
  linkSync(backup,p);
  check(a,false);
  unlinkSync(p);
  renameSync(backup,p);
  chmodSync(p,0o644);
  check(a,false);
  chmodSync(p,0o600);
  temporarily(p,file=>truncateSync(file,(8<<20)+1),()=>check(a,false));
  chmodSync(a.retained,0o755);
  check(a,false);
  chmodSync(a.retained,0o700);
  for(const directory of ['ordinary','earlier']){
    const extra=put(join(a.holder,directory),'extra','fiction');
    check(a,false);
    unlinkSync(extra);
  }
  check(a,true);
  assert.equal(positives,9);
  assert.equal(refusals,64);
  assert.equal(priorChecks,9);
  console.log(JSON.stringify({scope:'fictional bytes only',positives,refusals,priorChecks,
    ordinary:5,earlier:6,pins:8,replay:false,independentCustody:false,release:false}));
}finally{tmp.remove()}
