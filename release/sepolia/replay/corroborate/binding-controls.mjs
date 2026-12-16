// Independent controls for the Go binding. Alter inputs AFTER checking
// the actual historical signed tip, so these reach the inner checks.
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {mkdtempSync,unlinkSync,rmdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {verify} from './witness.mjs';
const [choice,history,dir,pin,...extra]=process.argv.slice(2);
assert(pin&&!extra.length);
const base=await verify(dir,choice,history,pin);
const w=decode(snapshot(join(dir,'witness.json'),3<<20));
const link=decode(snapshot(join(dir,'pki/link.json')));
const record={prior:base.prior,child:base.priorRoute.at(-1),
  signed:{root:base.signedRoot,slot:base.signedSlot},start:w.start.data.header,
  tip:w.tip.data.finalized_header,execution:w.execution,link,
  carry:w.follow?decode(snapshot(join(dir,'follow.json'))):null};
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const folder=mkdtempSync(join(tmpdir(),'binding-'));
const binary=join(folder,'lineage');
const passed=[];
const swap=value=>value.slice(0,-1)+(value.endsWith('0')?'1':'0');
const change=(obj,key)=>obj[key]=swap(obj[key]);
function inspect(body){
  const s=spawnSync(binary,['--consensus'],{input:Buffer.from(JSON.stringify(body)),
    timeout:15000,encoding:'utf8',maxBuffer:65536});
  if(s.error)throw s.error;
  return s;
}
function reject(name,fn){
  const input=structuredClone(record);
  fn(input);
  assert.notDeepEqual(input,record,name);
  const r=inspect(input);
  assert.equal(r.status,1,name);
  assert.equal(r.stdout,'',name);
  assert.match(r.stderr,/^INCOMPLETE\./,name);
  passed.push(name);
}
try{
  execFileSync('go',['build','-mod=readonly','-o',binary,path('lineage.go')],{
    cwd:path('../geth/'),timeout:180000,killSignal:'SIGKILL',
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',CGO_ENABLED:'0',GOFLAGS:''}});
  const result=inspect(record);
  assert.equal(result.status,0,result.stderr);
  const good=JSON.parse(result.stdout);
  assert.equal(good.link.root,base.beacon);
  assert.deepEqual(good.link.route,base.priorRoute);
  for(const k of ['prior','signed']){
    reject(k+' root',p=>change(p[k],'root'));
    reject(k+' slot',p=>p[k].slot+=32);
  }
  for(const k of ['start','tip']){
    reject(k+' proposer',p=>p[k].beacon.proposer_index=String(1+Number(p[k].beacon.proposer_index)));
    reject(k+' body',p=>change(p[k].beacon,'body_root'));
    reject(k+' execution commitment',p=>change(p[k],'execution_block_hash'));
    reject(k+' short branch',p=>p[k].execution_branch.pop());
    for(let i=0;i<11;i++)reject(k+' sibling '+i,p=>change(p[k].execution_branch,i));
  }
  for(const k of ['hash','timestamp','stateRoot','parentHash','slotNumber','blockAccessListHash'])
    reject('execution '+k,p=>change(p.execution,k));
  reject('wrong ancestor height',p=>p.child++);
  for(const k of record.carry?['link','carry']:['link']){
    reject(k+' older slot',p=>p[k].slot+=32);
    reject(k+' child',p=>p[k].child++);
    reject(k+' neighbor',p=>p[k].targets[0]++);
    reject(k+' embedded branch',p=>change(p[k].bootstrap.data.header.execution_branch,6));
    reject(k+' missing header',p=>p[k].headers.pop());
    reject(k+' trailing proof',p=>p[k].proofs.push(p[k].proofs.at(-1)));
    reject(k+' former root',p=>change(p[k].headers.at(-1),'parentBeaconBlockRoot'));
    for(let i=0;i<record[k].proofs.length;i++){
      const row=p=>p[k].proofs[i];
      const tag=k+' hop '+i+' ';
      reject(tag+'account',p=>change(row(p).accountProof,0));
      reject(tag+'other address',p=>change(row(p),'address'));
      reject(tag+'root',p=>change(row(p),'storageHash'));
      reject(tag+'code',p=>change(row(p),'codeHash'));
      reject(tag+'header',p=>change(p[k].headers[i],'stateRoot'));
      reject(tag+'duplicate proof',p=>row(p).storageProof.push(row(p).storageProof[0]));
      for(const j of row(record).storageProof.keys()){
        const item=p=>row(p).storageProof[j];
        reject(tag+'key '+j,p=>change(item(p),'key'));
        reject(tag+'value '+j,p=>change(item(p),'value'));
        reject(tag+'node '+j,p=>change(item(p).proof,0));
      }
    }
  }
  reject('wrong carry',p=>p.carry=p.carry?null:p.link);
  console.log(JSON.stringify({offline:true,fingerprint:pin,verified:good,passed:passed.length,controls:passed},null,2));
}finally{
  if(existsSync(binary))unlinkSync(binary);
  rmdirSync(folder);
}
