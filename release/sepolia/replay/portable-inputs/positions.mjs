// Compare every listed account and storage key at both execution boundaries.
// Only the query set is shared. Neither engine receives the other's answers.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {word} from '../../observer/state.mjs';
import {cwd,offline} from '../onboard/source.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {addresses,census} from './prestate.mjs';
import {serialize} from './serialize.mjs';

const {decodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const here=f=>fileURLToPath(new URL(f,import.meta.url));
const sha=raw=>createHash('sha256').update(raw).digest('hex');
const digest=x=>sha(JSON.stringify(x));
const json=(f,limit)=>decode(snapshot(f,limit));

// The reviewed source pins and dependencies are unchanged. The adapter observes
// only after validation, using an in-memory commit and two fresh DB views.
function runGeth(work,hash){
  let driver=readFileSync(join(cwd,'../independent/restore.go'));
  assert.equal(sha(driver),'c04d830e3f2ce54a60644365a0f8e5587a28a2bf8ec707a859fb14f63348cbde');
  driver=driver.toString('utf8');
  const needle='return write(dir, "receipts", r)';
  assert.equal(driver.split(needle).length,2);
  driver=driver.replace(needle,()=>`if err = write(dir, "receipts", r); err != nil { return err }
	root, err := s.Commit(cfg.Rules(header.Number, true, header.Time), header.Number.Uint64())
	if err != nil || root != header.Root { return errors.New("commit") }
	return positions(dir, state.NewDatabase(tree, state.NewCodeDB(db)), w.Root(), root)`);
  const source=join(work,'reader.go'),extra=join(work,'positions.go');
  writeFileSync(source,driver,{flag:'wx',mode:0o600});
  writeFileSync(extra,readFileSync(here('positions.go')),{flag:'wx',mode:0o600});
  const options={cwd,env:offline(),maxBuffer:2*1048576,timeout:240000,stdio:['ignore','pipe','pipe']};
  const out=execFileSync('go',['run','-mod=readonly',source,extra,work,hash],options);
  return JSON.parse(out);
}

function runEels(work,input){
  const command=resolve(process.env.CAW_EELS_PYTHON);
  const env={LANG:'C',LC_ALL:'C',HOME:work,PYTHONNOUSERSITE:'1',PYTHONPATH:resolve(process.env.CAW_EELS_SOURCE)};
  const out=execFileSync(command,['-B','-P',here('positions.py')],{
    input,timeout:480000,maxBuffer:2*1048576,stdio:['pipe','pipe','pipe'],env,cwd:work});
  return JSON.parse(out);
}

function parentAnswers(cache,queries,stateRoot){
  return queries.map(({address,keys},i)=>{
    const values=[];
    let fields;
    for(let j=0;j===0 || j<keys.length;j+=8){
      const proof=json(join(cache,'proof-'+i+'-'+j+'.json'));
      const a=inspectEthereumStateProof(proof,{address,stateRoot,storageKeys:keys.slice(j,j+8)});
      const row=a.accountExists?[BigInt(a.balance).toString(),BigInt(a.nonce).toString(),a.codeHash,a.storageHash]:null;
      if(j===0)fields=row;
      else assert.deepEqual(fields,row);
      for(const slot of a.storage)values.push([slot.key,word(slot.value)]);
    }
    return [address,fields,values];
  });
}

export function checkAnswers(anchors,queries,parent,g,e){
  assert.deepEqual(g.anchors,anchors);
  assert.deepEqual(e.anchors,anchors);
  assert.deepEqual(e.rows,g.rows);
  assert.equal(e.rows.length,2);
  const [before,after]=e.rows;
  assert.deepEqual(before,parent);
  assert.equal(before.length,queries.length);
  assert.equal(after.length,queries.length);
  const stats={accounts:queries.length,keys:0,changedAccounts:0,changedBalances:0,changedNonces:0,
    changedCodeHashes:0,changedStorageRoots:0,created:0,removed:0,changedWords:0,clearedWords:0};
  for(const [i,{address,keys}] of queries.entries()){
    const [pa,p,pre]=before[i],[na,n,post]=after[i];
    assert.equal(pa,address);
    assert.equal(na,address);
    assert.deepEqual(pre.map(x=>x[0]),keys);
    assert.deepEqual(post.map(x=>x[0]),keys);
    for(const fields of [p,n]){
      if(fields===null)continue;
      assert.equal(fields.length,4);
      for(const v of fields.slice(0,2))assert.match(v,/^(0|[1-9][0-9]{0,77})$/);
      for(const h of fields.slice(2))assert.match(h,/^0x[0-9a-f]{64}$/);
    }
    stats.keys+=keys.length;
    if(p===null && n!==null)stats.created++;
    if(n===null && p!==null)stats.removed++;
    if(digest(p)!==digest(n))stats.changedAccounts++;
    if(p && n){
      if(p[0]!==n[0])stats.changedBalances++;
      if(p[1]!==n[1])stats.changedNonces++;
      if(p[2]!==n[2])stats.changedCodeHashes++;
      if(p[3]!==n[3])stats.changedStorageRoots++;
    }
    for(const [j,[,v]] of post.entries()){
      assert.match(v,/^0x[0-9a-f]{64}$/);
      if(n===null)assert.equal(v,word(0));
      if(v!==pre[j][1]){
        stats.changedWords++;
        if(v===word(0))stats.clearedWords++;
      }
    }
  }
  return {...stats,parentSha256:digest(before),afterSha256:digest(after),querySha256:digest(queries)};
}

export async function positions(block,provider,cache){
  const data=await census(block,provider,cache);
  const envelope=json(join(cache,'payload.json'));
  const {input,sha256}=serialize(data,envelope);
  const {body,header,witness,stats}=data;
  const raw=envelope.data.message.payload.block_access_list;
  const readset=addresses(raw,header.blockAccessListHash);
  const anchors=[stats.parentRoot,header.stateRoot];
  const parent=parentAnswers(cache,readset,anchors[0]);
  const work=mkdtempSync(join(tmpdir(),'caw-positions-'));
  try{
    for(const [key,value] of Object.entries({body,header,witness,readset})){
      writeFileSync(join(work,key+'.json'),JSON.stringify(value),{mode:0o600,flag:'wx'});
    }
    const g=runGeth(work,header.hash);
    const e=runEels(work,input);
    const report=checkAnswers(anchors,readset,parent,g,e);
    assert.equal(report.accounts,stats.accounts);
    assert.equal(report.keys,stats.words);
    // Check the last committed storage write against both independently evaluated end states.
    let writes=0;
    for(const [i,[,list]] of decodeRlp(raw).entries()){
      for(const [slot,changes] of list){
        const key=word(slot==='0x'?0:slot);
        const value=changes.at(-1)[1];
        const actual=g.rows[1][i][2].find(x=>x[0]===key);
        assert.equal(actual[1],word(value==='0x'?0:value));
        writes++;
      }
    }
    const changed=mutate=>{
      const trial=structuredClone(e);
      mutate(trial.rows);
      assert.throws(()=>checkAnswers(anchors,readset,parent,g,trial));
    };
    const active=e.rows[1].findIndex(x=>x[1]!==null);
    const stored=e.rows[1].findIndex(x=>x[2].length);
    assert.ok(active>=0 && stored>=0 && report.changedWords && report.changedBalances);
    changed(r=>{r[1][active][1][0]=(BigInt(r[1][active][1][0])+1n).toString()});
    changed(r=>{r[1][active][1][1]=(BigInt(r[1][active][1][1])+1n).toString()});
    changed(r=>{r[1][active][1]=null});
    changed(r=>{r[0].pop()});
    changed(r=>{r[1][stored][2][0][1]=word(1n^BigInt(r[1][stored][2][0][1]))});
    changed(r=>{r[1][stored][2].shift()});
    changed(r=>{r[1]=r[0]});
    assert.throws(()=>checkAnswers([...anchors].reverse(),readset,parent,g,e));
    return {result:'PASS_WITHIN_SCOPE',scope:'LISTED_ACCOUNTS_AND_STORAGE',block,hash:header.hash,
      provider,inputSha256:sha256,anchors,report,finalWritesChecked:writes,
      engines:['Geth','EELS'],parentProofsVerified:true,controlsRefused:8,postStateRpcUsed:false,
      initialTrustEstablished:false,signaturesCheckedByThisCommand:false,independentOperators:false,
      signingEnabled:false,publicCawDeploymentVerified:false};
  }finally{rmSync(work,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [n,provider,cache,...extra]=process.argv.slice(2);
    assert.ok(n && provider && cache && !extra.length);
    console.log(JSON.stringify(await positions(Number(n),provider,resolve(cache)),null,2));
  }catch{
    console.error('INCOMPLETE. Verify both engines, every read and the parent-state proof inventory.');
    process.exitCode=1;
  }
}
