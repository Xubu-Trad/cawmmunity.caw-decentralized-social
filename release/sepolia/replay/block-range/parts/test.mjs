// Exercise the actual exporter and receiver using two *local* sources.
// Neither a separate PID nor a separate directory implies external custody.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {readFileSync,writeFileSync,rmSync,mkdtempSync,mkdirSync,renameSync,symlinkSync} from 'node:fs';
import {localArchive} from '../collect.mjs';
import {fromPieces,split} from '../../fragments/funded.mjs';
import {MissingPiece} from '../../fragments/store.mjs';
import {open} from './browse.mjs';
import {executable} from '../tip.mjs';
import {assemble,recover,Missing} from './join.mjs';
import {blocks,proofs,readRecord,proofFile} from './capture.mjs';

const [checker,decode,serve,lock,original,tip,other,output,withheld,...more]=process.argv.slice(2);
assert(!more.length&&withheld);
const work=mkdtempSync(join(tmpdir(),'numbered-'));
const folder=n=>join(work,n);
const stopOrder=[];
const servers=new Set();
const internals={};
async function archive(kind,argv,bytes){
  const proc=spawn(resolve(serve),argv,{stdio:['pipe','pipe','inherit'],cwd:work,env:{}});
  servers.add(proc);
  const done=once(proc,'exit');
  proc.stdin.end(bytes);
  const [line]=await Promise.race([once(proc.stdout,'data'),done.then(()=>{throw Error('archive shut down')})]);
  const rpc=localArchive(line.toString().trim());
  const calls={};
  internals[kind]=calls;
  return {async call(method,args){
    if(method==='eth_getBlockByNumber'){
      assert(argv[0]==='blocks'&&args.length===2&&args[1]===true);
    }else if(method==='eth_getProof'){
      assert(argv[0]==='proofs'&&args.length===3);
      assert.deepEqual(args.slice(1),[[],'0xaa']);
    }else assert.equal(method,'eth_chainId');
    calls[method]=(calls[method]||0)+1;
    return rpc(method,args);
  },async stop(){
    assert(proc.kill('SIGTERM'));
    await done;
    servers.delete(proc);
    await assert.rejects(rpc('eth_chainId',[]));
    stopOrder.push(kind);
  }};
}
const digest=data=>createHash('sha256').update(data).digest('hex');
function alter(s){return s.slice(0,-1)+(s.endsWith('0')?'1':'0')}
const save=(path,x)=>writeFileSync(path,JSON.stringify(x),{mode:0o600,flag:'wx'});
const reader=[checker,decode,lock,170,tip];
const a=folder('a'),b=folder('b'),c=folder('c'),d=folder('d'),e=folder('e');
const one=folder('one'),two=folder('two'),decoy=folder('decoy');
const inputs=[decoy,e,c,a,b,d,two,one];
const refused=[];
async function missing(name,list,role,n){
  const out=folder('bad'+refused.length);
  await assert.rejects(recover(...reader,list,out),err=>err instanceof Missing&&err.role===role&&err.at===n);
  assert.throws(()=>readFileSync(join(out,'complete.json')));
  refused.push(name);
}
try{
  const payload=readFileSync(join(original,'blocks.rlp'));
  const receipt=readFileSync(join(original,'end.nodes'));
  const h=await archive('older',['blocks'],payload);
  await blocks(h.call,1,53,a);
  const interrupted=async(m,args)=>{
    if(m==='eth_getBlockByNumber'&&args[0]==='0x4e')throw Error('disconnected');
    return h.call(m,args);
  };
  await assert.rejects(blocks(interrupted,54,100,b),/disconnected/);
  await h.stop();
  const g=await archive('newer',['blocks'],payload);
  await blocks(g.call,78,104,c);
  await blocks(g.call,102,169,d);
  await blocks(g.call,168,170,e);
  await g.stop();
  const bad=await archive('otherFork',['blocks'],readFileSync(join(other,'blocks.rlp')));
  await blocks(bad.call,166,170,decoy);
  await bad.stop();

  const parts=[decoy,e,c,a,b,d];
  assert.equal(servers.size,0);
  const plan=await assemble(...reader,parts);
  assert(plan.blocks.equals(payload));
  assert.equal(plan.request.targets.length,4);
  const source=await archive('stateLeft',['proofs','0xaa',plan.root],receipt);
  await proofs(source.call,plan.request,1,2,one);
  await source.stop();
  const source2=await archive('stateRight',['proofs','0xaa',plan.root],receipt);
  await proofs(source2.call,plan.request,3,4,two);
  await source2.stop();
  assert.equal(servers.size,0);

  // A plausible header with a false sender must not poison the good copy.
  let target=0;
  for(let i=1;i<=53;i++){
    const row=readRecord(join(a,i+'.json'));
    if(row.transactions.length){
      row.transactions[0].from=alter(row.transactions[0].from);
      save(join(decoy,i+'.json'),row);
      target=i;break;
    }
  }
  assert(target>0);
  const proof=proofFile(170,plan.request.targets[0]);
  const row=readRecord(join(one,proof));
  row.accountProof.pop();
  save(join(decoy,proof),row);
  writeFileSync(join(decoy,'55.json'),'{', {flag:'wx',mode:0o600});
  symlinkSync(join(b,'56.json'),join(decoy,'56.json'));
  const answer=await recover(...reader,inputs,output);
  assert.equal(answer.transactions,29);
  assert.equal(answer.separateCustodyProved,false);
  assert(answer.rejected>0);
  assert.deepEqual(answer.parts[0],{blocks:0,proofs:0});
  assert.equal(answer.parts.filter(r=>r.blocks>0).length,5);
  assert.equal(answer.parts.filter(r=>r.proofs>0).length,2);
  assert.equal(answer.parts.reduce((n,r)=>n+r.blocks,0),170);
  assert.equal(answer.blocksSha256,digest(payload));
  assert.equal(answer.nodesSha256,digest(receipt));
  const input=readFileSync(join(output,'blocks.rlp')),nodes=join(output,'end.nodes');
  const at=(n,name)=>executable(checker,lock,'--rewind',170,tip,n,nodes,input,name);
  const before=at(19,'nightjar').Earlier.Derived.names.nightjar;
  const after=at(20,'nightjar').Earlier.Derived.names.nightjar;
  assert.notEqual(before.owner,after.owner);
  assert.equal(before.Epoch,'1');assert.equal(after.Epoch,'2');
  assert.deepEqual(before.posts,after.posts);
  const selected=at(97,'nightjar');
  assert.deepEqual(selected.Earlier,at(97,'daybreak').Earlier);
  assert.equal(selected.Earlier.EarlierAccountProof,false);
  assert.equal(selected.AuthorityRecovered,false);
  assert.equal(selected.Digest,answer.endReport);
  const {contractsMatched,...measured}=selected.Earlier.Derived;
  assert.equal(contractsMatched,0);
  assert.equal(measured.escrow,'145000000000000000000000');
  assert.equal(measured.totalCredit,'144800000000000000000000');
  assert.equal(measured.totalStaked,'200000000000000000000');
  assert.equal(selected.Verified.escrow,'0');
  assert.equal(measured.names.nightjar.owner,after.owner);
  assert.equal(measured.names.nightjar.posts[0].Writer,before.owner);
  // Exercise the real fragmented receiver on the same stopped-source trial.
  // No username is selected until after the reconstructed binary files match.
  const proofFiles=plan.request.targets.map((addr,i)=>join(i<2?one:two,proofFile(170,addr)));
  const pieces=split(proofFiles,3);
  const sliced=await fromPieces(...reader,parts,pieces.slice().reverse(),folder('fragmented'));
  for(const key of ['blocksSha256','nodesSha256','endReport'])assert.equal(sliced[key],answer[key]);
  const rebuilt=open(checker,lock,folder('fragmented'),170,tip,97);
  assert.equal(rebuilt.evidence.selected,'DERIVED_BY_REPLAY');
  assert.equal(rebuilt.account('nightjar').owner,after.owner);
  assert.equal(rebuilt.find('@nightjar')[0].author,before.owner);
  const terminal=open(checker,lock,folder('fragmented'),170,tip,170);
  assert(terminal.evidence.directProofAtSelection);
  for(let i=0;i<3;i++){
    const bad=folder('missing-'+i);
    await assert.rejects(fromPieces(...reader,parts,pieces.filter((_,k)=>k!==i),bad),
      err=>err instanceof MissingPiece&&err.kind==='node');
    assert.throws(()=>readFileSync(join(bad,'complete.json')));
  }
  assert.equal(servers.size,0);

  // Withheld roots do not participate in reconstruction, account selection or
  // normalization. The only direct earlier lookup happens after the above.
  const direct=executable(checker,lock,'--rlp',170,tip,97,withheld,input);
  assert.equal(direct.Verified.contractsMatched,4);
  assert.deepEqual({...measured,contractsMatched:4},direct.Verified);

  await missing('interrupted middle',inputs.filter(x=>x!==c),'block',101);
  await missing('proof unavailable',inputs.filter(x=>x!==one),'account path',1);
  await missing('opposite tip only',inputs.filter(x=>x!==e),'block',170);
  await missing('missing beginning',inputs.filter(x=>x!==a),'block',53);
  renameSync(join(a,target+'.json'),folder('hidden'));
  await missing('false transaction origin only',inputs,'block',target);
  renameSync(folder('hidden'),join(a,target+'.json'));
  await assert.rejects(assemble(checker,decode,lock,170,alter(tip),parts),x=>x instanceof Missing&&x.at===170);
  await assert.rejects(assemble(...reader,[a,a]));
  await assert.rejects(recover(...reader,inputs,output));
  assert.equal(digest(readFileSync(join(output,'blocks.rlp'))),answer.blocksSha256);
  assert.equal(digest(readFileSync(join(output,'end.nodes'))),answer.nodesSha256);
  assert.equal(servers.size,0);
  console.log(JSON.stringify({scope:'INCOMPLETE_LOCAL_ARCHIVE_PARTS',
    externallyOperated:false,networkAfterExport:false,earlierProofInput:false,
    acquisition:internals,stopped:stopOrder,verified:answer,at97:direct.Digest,
    twoNamesMatched:true,transferChecked:true,priorWriterRetained:true,heldBackProofChecked:true,
    earlierEscrow:measured.escrow,finalEscrow:selected.Verified.escrow,
    refused:[...refused,'wrong external tip','duplicate part directory','overwrite']},null,2));
}finally{
  for(const child of servers)child.kill('SIGKILL');
  rmSync(work,{recursive:true,force:true});
}
