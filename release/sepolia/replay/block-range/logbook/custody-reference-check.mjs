// Isolated local cross-check. Both original inputs have ONE operator.
// No copy of any receipt, post, state frame, transfer summary or challenge response.
import assert from 'node:assert/strict';
import {join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdirSync,mkdtempDisposableSync,realpathSync,writeFileSync} from 'node:fs';
import {input} from '../state/state.mjs';
import {bindingOf} from './recover.mjs';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';

const here=n=>fileURLToPath(new URL(n,import.meta.url));
const repo=realpathSync(here('../../../../../'));
const load=p=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(input(p)));
const separate=(x,y)=>x!==y&&!x.startsWith(y+sep)&&!y.startsWith(x+sep);
const fresh=()=>randomBytes(32).toString('hex');

function check(root,paths){
  const roots=paths.map(p=>realpathSync(p));
  const locations=[repo,root,...roots];
  for(const [i,a] of locations.entries())for(const b of locations.slice(i+1))assert(separate(a,b));
  const copy=(a,b,k)=>writeFileSync(join(b,k),input(join(a,k)),{flag:'wx',mode:0o600});
  const folder=(d,name)=>{const p=join(d,name);mkdirSync(p,{mode:0o700});return p};
  const round=fresh(),dirs={};
  for(const name of ['first','second']){
    const step=folder(root,name);
    const [lhs,rhs]=roots.map(p=>join(p,name));
    const left=folder(step,'records'),right=folder(step,'held'),held=folder(right,'partial');
    for(const k of ['roles','blocks.ndjson','proofs.ndjson'])copy(lhs,left,k);
    copy(rhs,right,'roles');
    const old=join(rhs,'partial');
    copy(old,held,'.scope');
    for(let i=1;i<=170;i++)copy(old,held,'header-'+i+'.json');
    for(let i=0;i<4;i++)copy(old,held,'account-'+i+'.json');
    dirs[name]={records:left,held:right};
  }
  let processes=0;
  const run=(name,kind,id,expected='-',code=0)=>{
    const own=dirs[name][kind],sources=kind==='records'?[join(own,'blocks.ndjson'),join(own,'proofs.ndjson')]:
      [join(own,'partial')];
    const forbid=[...roots,...Object.values(dirs).flatMap(x=>Object.values(x))].filter(x=>x!==own);
    const guard="const p=process.permission;if(!p||p.has('fs.write')||p.has('child')||JSON.parse(process.env.DENY).some(x=>p.has('fs.read',x))) process.exit(81)";
    const child=spawnSync('unshare',['--user','--map-current-user','--net','--',
      process.execPath,'--permission','--allow-fs-read='+repo,'--allow-fs-read='+own,
      '--import','data:text/javascript,'+encodeURIComponent(guard),here('custody-reference.mjs'),
      expected==='-'?'reference':'match','trial',id,join(own,'roles'),expected,kind,...sources],
      {cwd:own,env:{PATH:process.env.PATH,DENY:JSON.stringify(forbid)},input:'',encoding:'utf8',
        timeout:60000,maxBuffer:16384});
    processes++;
    if(child.status!==code)throw Error('unexpected reference exit '+child.status);
    if(code===2){
      assert.equal(child.stdout,'');
      assert.match(child.stderr,/^INCOMPLETE/);
      return;
    }
    assert.equal(child.stderr,'');
    const x=JSON.parse(child.stdout);
    assert(x.headers===170&&x.programProofs===4&&!x.independentCustody&&!x.transactionHistoryChecked);
    if(expected==='-')assert(x.fingerprint&&!x.tip&&!x.binding&&!x.matchedOutsideValue);
    else{
      assert(x.matchedOutsideValue&&x.privateOutput);
      assert.equal(x.tip,load(here('../eels/results/'+name+'.json')).terminalHash);
      assert.equal(x.binding,bindingOf(load(join(own,'roles'))));
    }
    return x;
  };
  const cases=['first','second'];
  const fingerprints=cases.map(name=>run(name,'records',round).fingerprint);
  assert.notEqual(...fingerprints);
  for(const [i,name] of cases.entries()){
    const pin=run(name,'held',round).fingerprint;
    assert.equal(pin,fingerprints[i]);
    const a=run(name,'records',round,pin),b=run(name,'held',round,fingerprints[i]);
    assert.deepEqual(a,b);
    run(name,'held',round,fingerprints[1-i],2);
    run(name,'records',fresh(),pin,2);
  }
  assert.equal(processes,12);
  return {scope:'LOCAL_REFERENCE_REHEARSAL',histories:2,operators:1,headersPerHistory:170,
    accountPathsPerHistory:4,processes,matches:4,otherHistoryRefusals:2,otherRoundRefusals:2,
    externalNetworkDisabled:true,peerAndOriginalDirectoriesDenied:true,receiptsSupplied:false,
    matchedPreviousTerminalHashes:true,pinsPublished:false,independentChannelProved:false,
    independentCustody:false,timeProved:false,publicFinality:false,signingEnabled:false};
}
try{
  assert(process.argv.length===4&&process.platform==='linux');
  const work=mkdtempDisposableSync(join(realpathSync(tmpdir()),'caw-reference-'));
  try{console.log(JSON.stringify(check(work.path,process.argv.slice(2)),null,2))}finally{work.remove()}
}catch{
  console.error('INCOMPLETE. Check the two local stores, network namespaces and reference files.');
  process.exitCode=2;
}
