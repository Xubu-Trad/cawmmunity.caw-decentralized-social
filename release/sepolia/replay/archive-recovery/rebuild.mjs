// Offline and additive. Assemble the ordinary files-mode input contract
// from separate body and witness stores. Nothing is read from a wallet,
// an operator-supplied status label, or an RPC receipt.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {closeSync,existsSync,fsyncSync,linkSync,lstatSync,mkdirSync,openSync,realpathSync,unlinkSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {unpack} from '../independent/restore.mjs';
import {fixtures} from '../independent/fixtures.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {plan} from '../portable-inputs/plan.mjs';
import {census} from '../portable-inputs/prestate.mjs';
import {serialize} from '../portable-inputs/serialize.mjs';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {records,separate} from './records.mjs';
import {producer,Missing} from './trie.mjs';
import {sha,json,identify,limits,checked} from './references.mjs';

const {keccak256}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
export function directory(dir,create=false) {
  if(create&&!existsSync(dir))mkdirSync(dir,{mode:0o700});
  assert(lstatSync(dir).isDirectory() && realpathSync(dir)===dir);
}
export function persist(path,data) {
  // No partial file acquires a canonical name. link() also refuses to clobber
  // an unrelated or concurrently committed file. Only our own scratch name
  // is unlinked. Unexpected files and older evidence remain available.
  const dir=resolve(path,'..');
  directory(dir);
  const temp=join(dir,'.partial-'+randomUUID());
  const fd=openSync(temp,'wx',0o600);
  try {
    try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
    linkSync(temp,path);
  }finally{unlinkSync(temp);}
  const parent=openSync(dir,'r');
  try{fsyncSync(parent);}finally{closeSync(parent);}
}

export async function rebuild(bodyDir,witnessDir,output,budget=Infinity,progress=()=>{}){
  // A path chooses the pinned witness. An explicit list selects ordinary
  // files instead. There is never automatic fallback between profiles.
  const paths=Array.isArray(witnessDir);
  let activeSource=null;
  const report={status:'INCOMPLETE',assembly:paths?'proof-records':'pinned-witness',stages:{headersAndPayloads:'INCOMPLETE',parentState:'NOT_RUN',replay:'NOT_RUN'},
    network:false,blocks:[],...limits};
  let current='body',where='historical body store',writes=0;
  try{
    assert(budget===Infinity || (Number.isSafeInteger(budget) && budget>=0 && budget<=4096));
    if(paths){
      const roots=separate(bodyDir,output,...witnessDir);
      [bodyDir,output]=roots;
      witnessDir=roots.slice(2);
      assert(witnessDir.length>=1 && witnessDir.length<=4);
    }else{
      [bodyDir,witnessDir,output]=separate(bodyDir,witnessDir,output);
    }
    directory(bodyDir);
    for(const b of blocks)directory(join(bodyDir,String(b.number)));
    const {data,report:found}=identify(bodyDir);
    report.references=found;
    report.stages.headersAndPayloads='REFERENCES_ONLY';
    progress('references',found);
    report.stages.parentState='INCOMPLETE';
    current='output';where='destination';
    directory(output,true);
    for(const [i,{number}] of blocks.entries()){
      const {header,body,files}=data[i];
      const stat={block:number,retained:0,created:0,proofs:0,supplements:0,codes:0};
      report.blocks.push(stat);
      const block=String(number);
      const dir=join(output,block);
      directory(dir,true);
      const rawDir=join(bodyDir,block);
      let supplied=null,make=null;
      current='parent';where=block+'/parent.json';
      const parent=snapshot(join(rawDir,'parent.json'));
      const tip=checked(decode(parent),header.parentHash,number-1);
      stat.parentRoot=tip.stateRoot;
      function accept(name,material,validate) {
        const path=join(dir,name);
        where=block+'/'+name;
        if(existsSync(path)){
          const previous=snapshot(path);
          validate(previous);
          stat.retained++;
          return;
        }
        if(writes>=budget)throw new Missing('interruption');
        let bytes;
        if(supplied){
          try{bytes=supplied.read(name);}
          finally{activeSource=supplied.active();}
        }else bytes=material();
        assert(bytes.length>0 && bytes.length<=1048576);
        validate(bytes);
        activeSource=null;
        persist(path,bytes);
        writes++;stat.created++;
      }
      for(const [id,val] of Object.entries({...files,parent})){
        accept(id+'.json',()=>val,b=>assert(val.equals(b),'input drift'));
      }
      if(paths){
        stat.newHeaders=stat.created;
        current='record stores';where=block;
        supplied=records(witnessDir,number);
      }else{
        current='witness';where=block+'/external.json';
        const external=join(witnessDir,block);
        directory(witnessDir);directory(external);
        const pin=fixtures[number];
        const bytes=snapshot(join(external,'external.json'),pin.bytes);
        stat.witnessSha256=sha(bytes);
        assert.equal(stat.witnessSha256,pin.digest);
        const raw=unpack(bytes,header);
        assert.deepEqual(raw.body,body);
        assert.deepEqual(raw.witness.headers,[tip.rlp]);
        make=producer(tip.stateRoot,raw.witness);
        Object.assign(stat,{nodes:make.nodeCount,contracts:make.codeCount});
      }
      const selector={blockHash:header.parentHash,requireCanonical:true};
      current='proof paths';
      // A blank response plan gives the full key order even when some
      // responses survived. Validate existing items before accepting them.
      for(const [j,{address,keys}] of data[i].accountList.entries()){
        for(let off=0;off===0||off<keys.length;off+=8){
          const wanted=keys.slice(off,off+8);
          const name='proof-'+j+'-'+off+'.json';
          accept(name,()=>json(make.response(address,wanted)),b=>{
            inspectEthereumStateProof(decode(b),{address,storageKeys:wanted,stateRoot:tip.stateRoot});
          });
          stat.proofs++;
        }
      }
      current='supplemental paths';where=block+'/plan';
      const todo=await plan(number,dir);
      assert(['code and deletion siblings','input checks only'].includes(todo.stage));
      for(const {name,method,params} of todo.requests){
        assert.deepEqual(params.at(-1),selector);
        const [address,keys]=params;
        if(method==='eth_getCode'){
          assert(/^code-0x[0-9a-f]{64}\.json$/.test(name));
          const hash=name.slice(5,-5);
          accept(name,()=>json(make.code(address,hash)),b=>assert.equal(keccak256(decode(b)),hash));
        }else{
          assert(method==='eth_getProof' && /^sibling-0x[0-9a-f]{64}\.json$/.test(name));
          const hash=name.slice(8,-5);
          accept(name,()=>json(make.response(address,keys)),b=>{
            const v=decode(b);
            inspectEthereumStateProof(v,{address,storageKeys:keys,stateRoot:tip.stateRoot});
            assert.equal(v.storageProof[0].proof.filter(item=>keccak256(item)===hash).length,1);
          });
        }
      }
      current='input audit';where=block+'/files';
      // An independent read verifies the outputs again. In particular no
      // retained code, sibling, state path or metadata label grants a pass.
      const result=await census(number,'files',dir);
      const input=serialize(result,decode(files.payload));
      const stats=result.stats;
      assert.equal(stat.proofs,stats.proofResponses);
      Object.assign(stat,{supplements:stats.supplementalResponses,codes:stats.uniqueCodes,
        accounts:stats.accounts,storageWords:stats.words,usedNodes:stats.uniqueNodes,
        inputSha256:input.sha256,requestRoot:input.requestRoot});
      // plan lists only missing code and sibling records. The full census
      // validated the others from disk even if there was nothing to create.
      if(paths){
        stat.sources=supplied.finish();
        assert.equal(stat.sources.reduce((a,b)=>a+b.read,0),stat.created-stat.newHeaders);
      }
      const already=stat.codes+stat.supplements-todo.requests.length;
      assert(Number.isSafeInteger(already) && already>=0);
      stat.retained+=already;
      assert.equal(stat.created+stat.retained,4+stat.proofs+stat.codes+stat.supplements);
      progress('block',stat);
    }
    report.stages.parentState='VERIFIED_INPUTS';
    report.status='INPUTS_ONLY';
  } catch (err) {
    const gap=err instanceof Missing;
    report.firstUnavailable={stage:current,record:where,kind:gap?err.kind:
      err.code==='ENOENT'?'missing':err.code==='EEXIST'?'conflict':'rejected'};
    if(activeSource!==null)report.firstUnavailable.sourceIndex=activeSource;
    if(gap&&err.digest)report.firstUnavailable.commitment=err.digest;
    progress('incomplete',report.firstUnavailable,err);
  }
  return report;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [source,archive,target,...args]=process.argv.slice(2);
  assert(source && archive && target && (!args.length || (args.length===2 &&
    args[0]==='--stop-after' && /^(0|[1-9][0-9]{0,3})$/.test(args[1]))));
  const result=await rebuild(source,archive,target,args.length?Number(args[1]):Infinity);
  console.log(JSON.stringify(result,null,2));
  if(result.status!=='INPUTS_ONLY')process.exitCode=2;
}
