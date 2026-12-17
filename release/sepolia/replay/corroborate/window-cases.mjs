// One offline committee replay, followed by changed inputs to the Go
// storage verifier in isolation. Never run a binary from the evidence tree.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {windowProof} from './window.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {createHash} from 'node:crypto';
const args=process.argv.slice(2);
const alternate=args[0]==='--tenderly-from';
const from=alternate?args.splice(0,2)[1]:null;
assert(!alternate||/^[2-5]$/.test(from),'explicit switch point');
const accepted=await windowProof(['verify',...args],alternate?Number(from):undefined);
const mode=alternate?'--window-tenderly':'--window';
const folder=args.at(-2);
const link=decode(snapshot(join(folder,'checkpoint','pki','link.json')));
const raw=snapshot(join(folder,'window.json'));
assert.equal(createHash('sha256').update(raw).digest('hex'),args[0]);
const input={older:{slot:accepted.earlierSlot,root:accepted.earlierRoot},checkpoint:accepted.slot,
  parent:accepted.header,head:link.headers[0],earlier:link.headers.at(-1),sources:decode(raw).sources};
const tmp=mkdtempSync(join(tmpdir(),'rings-'));
const binary=join(tmp,'verify');
const tests=[];
const path=x=>fileURLToPath(new URL(x,import.meta.url));
const inspect=(v,flag=mode)=>spawnSync(binary,[flag],{input:JSON.stringify(v),encoding:'utf8',timeout:15000,maxBuffer:65536});
const flip=(x,k)=>x[k]=x[k].slice(0,-1)+(x[k].endsWith('1')?'0':'1');
function reject(label,fn){
  const payload=structuredClone(input);
  fn(payload);
  assert.notDeepEqual(payload,input,label);
  const trial=inspect(payload);
  assert.equal(trial.status,1,label);
  assert.equal(trial.stdout,'',label);
  assert.match(trial.stderr,/^INCOMPLETE\./,label);
  tests.push(label);
}
try{
  execFileSync('go',['build','-mod=readonly','-o',binary,path('lineage.go')],{
    cwd:path('../geth/'),timeout:180000,env:{...process.env,GOTOOLCHAIN:'local',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0',GOPROXY:'off'}});
  const run=inspect(input);
  assert.equal(run.status,0,run.stderr);
  assert.equal(JSON.parse(run.stdout).beacon,accepted.earlierRoot);
  const other=inspect(input,alternate?'--window':'--window-tenderly');
  assert.equal(other.status,1);
  assert.equal(other.stdout,'');
  assert.match(other.stderr,/^INCOMPLETE\./);
  tests.push('unselected source policy');
  reject('missing provider',p=>p.sources.pop());
  reject('same provider label',p=>p.sources[0].provider=p.sources[1].provider);
  reject('older slot',p=>p.older.slot-=32);
  reject('older root',p=>flip(p.older,'root'));
  reject('replacement checkpoint',p=>p.checkpoint+=32);
  reject('execution reference',p=>flip(p,'parent'));
  reject('swapped header',p=>[p.head,p.earlier]=[p.earlier,p.head]);
  reject('changed state root',p=>flip(p.head,'stateRoot'));
  reject('adjacent header',p=>flip(p.earlier,'parentBeaconBlockRoot'));
  for(const [i,item] of input.sources.entries()) {
    for(const key of ['blocks','roots']) {
      const name=item.provider+' '+key+' ';
      const row=p=>p.sources[i][key];
      for(const field of ['address','storageHash','codeHash'])reject(name+field,p=>flip(row(p),field));
      reject(name+'account path',p=>flip(row(p).accountProof,0));
      reject(name+'missing word',p=>row(p).storageProof.pop());
      reject(name+'repeated word',p=>row(p).storageProof.push(row(p).storageProof[0]));
      for(const j of item[key].storageProof.keys()){
        const slot=p=>row(p).storageProof[j];
        reject(name+'key '+j,p=>flip(slot(p),'key'));
        reject(name+'value '+j,p=>flip(slot(p),'value'));
        reject(name+'path '+j,p=>flip(slot(p).proof,0));
      }
    }
  }
  console.log(JSON.stringify({offline:true,verified:accepted,refused:tests.length,tests},null,2));
}finally{rmSync(tmp,{recursive:true,force:true})}
