// node standby-test.mjs /path/to/check old.block.json later.block.json
// Both files are ordinary read-only block ranges. They never contain
// builder RPC URLs, credentials, a passphrase, recovery hints or name indexes.
import {mkdtempSync, copyFileSync, readFileSync, rmSync, writeFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {collect,localArchive} from './collect.mjs';

const [bin,old,tip,...extra]=process.argv.slice(2);
const fresh=extra.length===3 && extra[0]==='--fresh' && extra.slice(1).every(x=>/^0x[0-9a-f]{64}$/.test(x));
assert(bin && old && tip && (!extra.length || fresh));
const here=mkdtempSync(join(tmpdir(),'caw-range-'));
const ref=JSON.parse(readFileSync(new URL('./reference.json',import.meta.url)));
if(fresh)for(const [i,stage] of ref.cases.entries())stage.tip=extra[i+1];
const build=new URL('../../funded-build.json',import.meta.url);
const hash=data=>createHash('sha256').update(data).digest('hex');
const flip=s=>s.slice(0,-1)+(s.endsWith('1')?'0':'1');

async function separate(file,n,pin) {
  const source=mkdtempSync(join(here,'source-'));
  copyFileSync(file,join(source,'blocks'));
  copyFileSync(new URL('./standby.mjs',import.meta.url),join(source,'serve.mjs'));
  // Only this fixture's two files are readable through the Node permission model.
  const p=spawn(process.execPath,['--permission','--allow-fs-read='+source,'serve.mjs','blocks'],{
    cwd:source,stdio:['ignore','pipe','inherit'],env:{}
  });
  let rpc,packet;
  const counts={};
  try{
    const [line]=await Promise.race([
      once(p.stdout,'data'),
      once(p,'exit').then(()=>{throw Error('archive stopped')})
    ]);
    rpc=localArchive(line.toString().trim());
    let firstBody=true;
    await assert.rejects(collect(async(m,params)=>{
      if(m==='eth_getRawTransactionByHash' && firstBody){
        firstBody=false;
        throw Error('one missing body');
      }
      return rpc(m,params);
    },n,pin),/one missing body/);
    await assert.rejects(rpc('eth_getProof',['0x'+'0'.repeat(40),['0x0'],'latest']));
    await assert.rejects(rpc('eth_call',[]));
    packet=await collect(async(m,params)=>{
      if(m==='eth_getProof')assert.deepEqual(params.slice(1),[[],{blockHash:pin,requireCanonical:true}]);
      counts[m]=(counts[m]??0)+1;
      return rpc(m,params);
    },n,pin);
  }finally{
    if(p.exitCode===null){const done=once(p,'exit'); p.kill('SIGTERM'); await done}
    rmSync(source,{recursive:true});
  }
  await assert.rejects(rpc('eth_chainId',[]));
  assert.equal(counts.eth_getBlockByHash,n);
  assert.equal(counts.eth_getProof,4);
  assert.equal(counts.eth_chainId,1);
  assert.equal(Object.keys(counts).length,5);
  return {counts,packet};
}

function verify(dir,input,n,pin,query,ok=true){
  const args=[String(n),pin,'lock.json',...(query?[query]:[])];
  const r=spawnSync(resolve(bin),args,{cwd:dir,input,timeout:30000,env:{},encoding:'utf8'});
  assert(!r.error && !r.signal);
  if(!ok){
    assert.equal(r.status,1);
    assert.equal(r.stdout,'');
    assert.match(r.stderr,/^INCOMPLETE\./);
    return r.stderr.trim();
  }
  assert.equal(r.status,0,r.stderr);
  const o=JSON.parse(r.stdout);
  assert.equal(o.Match,query??'');
  assert.equal(o.AuthorityRecovered,false);
  assert.equal(o.PublicFinality,false);
  assert.equal(o.FullWorldState,false);
  return o;
}
async function stage(file,expected){
  const {height:n,tip:pin}=expected;
  const {packet,counts}=await separate(file,n,pin);
  assert.equal(counts.eth_getRawTransactionByHash,expected.transactions);
  assert.equal(counts.eth_getTransactionReceipt,expected.transactions);
  // Shut down and remove the fixture before choosing either name.
  const dir=mkdtempSync(join(here,'verify-'));
  copyFileSync(build,join(dir,'lock.json'));
  assert.deepEqual(readdirSync(here),[dir.slice(here.length+1)]);
  const input=JSON.stringify(packet);
  const whole=verify(dir,input,n,pin);
  if(!fresh)assert.equal(whole.Digest,expected.allNamesDigest);
  const v=whole.Verified;
  assert.equal(packet.blocks[96].header.hash,ref.cases[0].tip,'unrelated trial histories');
  assert.equal(v.transactions,expected.transactions);
  assert.equal(v.reverted,expected.reverted);
  assert.equal(v.contractsMatched,4);
  assert.deepEqual(Object.keys(v.names).sort(),['daybreak','nightjar']);
  assert.equal(BigInt(v.escrow),BigInt(v.totalCredit)+BigInt(v.totalStaked));
  for(const name of Object.keys(v.names)){
    const individual=verify(dir,input,n,pin,name);
    assert.equal(individual.Digest,whole.Digest);
    assert.deepEqual(individual.Verified,v);
  }
  const first=v.names.nightjar,want=expected.originalName;
  for(const k of ['Credit','Direct','Epoch','Pending','Rewards','Stake']){
    assert.equal(first[k],want[k.toLowerCase()]);
  }
  assert.equal(v.walletNonce,want.walletNonce);
  assert.equal(v.walletTokens,want.walletTokens);
  assert.deepEqual(first.posts.map(p=>[p.Block,p.Epoch,p.Body]),expected.posts);
  assert.notEqual(first.posts[0].Writer,first.owner);
  assert.equal(first.posts[1].Writer,first.owner);
  const controls={};
  controls.missingName=verify(dir,input,n,pin,'absent',false);
  controls.changedTip=verify(dir,input,n,flip(pin),undefined,false);
  for(const [k,t] of Object.entries(expected.secondName))assert.equal(v.names.daybreak[k],t);
  assert.deepEqual([v.totalCredit,v.totalStaked,v.escrow],expected.totals);
  assert.deepEqual(v.ownership.map(x=>x.Block),[7,13,20]);
  assert.equal(v.ownership[2].To,first.owner);
  assert.equal(v.ownership[0].To,v.ownership[2].From);
  assert.equal(v.ownership[1].To,v.names.daybreak.owner);
  assert.equal(v.names.daybreak.posts.length,1);
  assert.equal(v.names.daybreak.posts[0].Body,'The second bell.');
  const tests={
    'missing block':p=>p.blocks.splice(5,1),
    'substituted parent':p=>p.blocks[6].header.parentHash=pin,
    'omitted transfer':p=>p.blocks[19].entries=[],
    'altered raw':p=>{const t=p.blocks[19].entries[0];t.raw=flip(t.raw)},
    'receipt status':p=>p.blocks[19].entries[0].receipt.status='0x0',
    'false post':p=>{const logs=p.blocks[16].entries[0].receipt.logs;const l=logs.find(l=>l.data.length>200);assert(l);l.data=flip(l.data)},
    'gas':p=>p.blocks[0].entries[0].receipt.gasUsed='0x0',
    'changed account':p=>p.accounts.reverse(),
    'missing proof':p=>p.accounts[2]=[],
    'corrupt path':p=>p.accounts[0][0]=flip(p.accounts[0][0]),
    'injected lookup':p=>p.username='nightjar'
  };
  for(const [label,edit] of Object.entries(tests)){
    const bad=structuredClone(packet);edit(bad);
    controls[label]=verify(dir,JSON.stringify(bad),n,pin,undefined,false);
  }
  writeFileSync(join(dir,'lock.json'),'{}');
  controls.changedLock=verify(dir,'',n,pin,undefined,false);
  assert.equal(controls.changedLock,'INCOMPLETE. funded build lock');
  rmSync(dir,{recursive:true});
  return {height:n,tip:pin,counts,names:Object.keys(v.names),digest:whole.Digest,
    gas:v.gas,reverted:v.reverted,contractsMatched:v.contractsMatched,
    acquiredSha256:hash(input),controls};
}

try{
  const first=await stage(old,ref.cases[0]);
  const last=await stage(tip,ref.cases[1]);
  console.log(JSON.stringify({result:'PASS_WITHIN_SCOPE',scope:ref.scope,pins:fresh?'OPERATOR_SUPPLIED':'EXAMPLE_ONLY',first,last,
    unavailability:['missing raw body','storage proof query','eth_call','archive stopped'],
    separateOperator:false,publicFundedDeployment:false,authorityRecovered:false},null,2));
}finally{
  rmSync(here,{recursive:true,force:true});
}
