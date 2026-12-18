// Optional offline cross-check with the separate gas and account observer at #85.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {census} from './prestate.mjs';
import {serialize} from './serialize.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {execute} from '../diverse/engines.mjs';
import {fromGeth} from '../receipts/compare.mjs';
import {unpack} from '../onboard/stateless.mjs';

const observer='b8de209b99eed81887318a874c4b4d8bddd83c2c';
const pins={
  "README.md": "8f2dd8812bd06307d9ca3d29f40dea5b0ee380ce867054fab3f761ae22ca0c0d",
  "compare.mjs": "d1824e2c3f7ce5f21ae25b7e2b3cd9aef6090c2332a445b4433bcc84f7e796d4",
  "dimensions.test.mjs": "639f7d6b531882743bbe95a802e280f71ac12db3f4031602711e085cea5db45e",
  "driver.mjs": "353fde193f18ed627891eef91f39aadd8ace583b5db5c0b76499b8bef939921b",
  "inputs.mjs": "23d85e5dd5dad810763f3ad6969fc717cc29fa1709c58ee02c2722f2c104c849",
  "observer.go": "24334bd9d7766b64318c193fdb08ed968228c47afc0f9cf54fd33040facdb3d9",
  "result.json": "2a8dc458abe7da313e27be99b8c4ba189550a2e3a6e2c2333a4c381ffed67b56",
  "reviewed.mjs": "6efa552ab38ceb063f6cc83d7ae59c32efb2490f1bb53683b52b1e0cb2dbdf6f",
  "run.mjs": "db7e9bd473598a978ab7216152abd5e37d28e1bfc3df47ecbbd7d3439faa95bf",
  "settlement.py": "1a3214fa776e5bdd747dbdfff3122181fa797945b39b07d27b547452c81ce2d2"
};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export function requireObserver(dir){
  const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8',timeout:30000}).trim();
  assert.equal(git('rev-parse','HEAD'),observer,'use the original observer checkout');
  assert.equal(git('rev-parse','HEAD^{tree}'),'0493bceefeb1624006d3bf0f633f895e8caa9118');
  assert.equal(git('status','--porcelain','--untracked-files=normal'),'','use a clean checkout');
  const source=join(dir,'release/sepolia/replay/dimensions');
  for(const [name,pin] of Object.entries(pins)){
    assert.equal(sha(readFileSync(join(source,name))),pin,'observer '+name);
  }
  return source;
}

// The observer remains the sole authority for selecting an allowed digest.
// Only these fixed diagnostics may cross the CLI boundary. Never echo argv,
// environment values, the executable location or an assertion containing them.
class ReviewFailure extends Error {}
export function reviewDiagnostic(error){
  return error instanceof ReviewFailure ? error.message : null;
}
async function reviewedTool(source,args){
  const {reviewedBinary}=await import(pathToFileURL(join(source,'reviewed.mjs')).href);
  try{return reviewedBinary(args,process.env.CAW_ETHREX_SHA256)}
  catch{
    throw new ReviewFailure('INCOMPLETE. Ethrex review pin rejected. For a separately approved build pass --operator-reviewed-binary "$APPROVED_SHA256" after files or examples and check CAW_ETHREX_SHA256. Do not infer approval from the installed file.');
  }
}

export async function preflight(dir,args=[]){
  const binarySha256=await reviewedTool(requireObserver(dir),args);
  try{
    assert.equal(sha(snapshot(process.env.CAW_ETHREX,64*1048576)),binarySha256);
  }catch{
    throw new ReviewFailure('INCOMPLETE. The local Ethrex file is missing, unreadable or differs from the approved SHA-256. Check CAW_ETHREX against the reviewed build before replay.');
  }
}

export async function measure(dir,block,provider,cache,args=[]){
  const source=requireObserver(dir);
  const loader=name=>import(pathToFileURL(join(source,name+'.mjs')).href);
  const {drivers,python}=await loader('driver');
  const {verify,controls}=await loader('compare');
  const {parent}=await loader('inputs');
  const binarySha256=await reviewedTool(source,args);
  const reference=JSON.parse(readFileSync(join(source,'result.json')));
  const expected=reference.blocks.find(x=>x.block===block);
  assert.ok(expected && [12332195,12333044].includes(block));
  const data=await census(block,provider,cache);
  const envelope=decode(snapshot(join(cache,'payload.json')));
  const encoded=serialize(data,envelope);
  const {input}=encoded;
  const {header}=data;
  assert.equal(header.hash,expected.hash);
  assert.equal(encoded.requestRoot,expected.requestRoot);
  const {body,witness}=unpack(input,header);
  const prev=parent(input,header);
  const work=mkdtempSync(join(tmpdir(),'caw-observer-'));
  try{
    function runFolder(name,proof=witness){
      const folder=join(work,name);
      mkdirSync(folder,{mode:0o700});
      for(const [key,value] of Object.entries({body,header,witness:proof,prior:{carry:false}})){
        writeFileSync(join(folder,key+'.json'),JSON.stringify(value)+'\n',{flag:'wx',mode:0o600});
      }
      return folder;
    }
    const tools=drivers(work);
    const original=runFolder('standard-execution');
    tools.run(original,header.hash,false);
    const roots=tools.commitments(original,header.hash);
    for(const k of ['StateRoot','ParentHash','Hash','ReceiptsRoot','TransactionsRoot'])
      assert.equal(roots[k],header[k[0].toLowerCase()+k.slice(1)],k);
    const folder=runFolder('measured');
    const observed=JSON.parse(tools.run(folder,header.hash,true));
    for(const key of ['block','receipts']){
      const digest=p=>sha(readFileSync(join(p,key+'.json')));
      assert.equal(digest(folder),digest(original));
    }
    const geth=fromGeth(original,header.hash);
    const {point,before,after}=observed;
    assert.deepEqual(point,{number:block,hash:header.hash,stateRoot:header.stateRoot,gasUsed:Number(header.gasUsed)});
    assert.equal(after.word,header.parentHash);
    assert.notEqual(before.word,after.word);
    const rust=execute(input,{binary:process.env.CAW_ETHREX,binarySha256});
    const eels=python(input,work);
    assert.deepEqual(eels.anchors,[[prev.hash,prev.stateRoot],[point.hash,point.stateRoot]]);
    assert.deepEqual(eels.before,before);
    assert.deepEqual(eels.after,after);
    const values=[input,header,geth,eels.report,rust,observed.rows,eels.rows];
    const receipts=verify(...values);
    const negative=controls(...values);
    assert.equal(receipts.matched,body.transactions.length);
    assert.equal(BigInt(receipts.blockGas),BigInt(point.gasUsed));
    const observation={block,hash:header.hash,parentHash:prev.hash,carried:false,inputSha256:sha(input),
      parentState:prev.stateRoot,parentGas:BigInt(prev.gasUsed).toString(),baseFeeWei:BigInt(header.baseFeePerGas).toString(),
      stateRoot:header.stateRoot,transactionsRoot:header.transactionsRoot,receiptsRoot:header.receiptsRoot,
      requestRoot:rust.requestRoot,receipts,before,after,negative};
    // Different proof-node layouts are allowed. Compare every measured field,
    // preserving both input digests and any separate approved Ethrex digest.
    const {inputSha256:referenceInput,...referenceFields}=expected;
    const {inputSha256:newInput,...result}=observation;
    assert.deepEqual(result,referenceFields);
    tools.refuse(runFolder('missingParent',{...witness,headers:[]}),header.hash,/witness header count/);
    tools.refuse(runFolder('missingState',{...witness,state:[]}),header.hash,
      /missing trie node|missing state|not found|incomplete witness|unavailable state/);
    return {status:'PASS_WITHIN_SCOPE',scope:'HISTORICAL_SEPOLIA_FIXED_HEADERS',
      chainId:11155111,observer,provider,referenceInput,newInput,versionedHashes:encoded.versionedHashes,
      matchedReferenceMeasurements:true,initialTrustEstablished:false,independentOperator:false,
      signatureChainCheckedByThisCommand:false,publicCaw:false,statelessFixtureUsed:false,providerReceiptInput:false,
      orderedReceiptsAndGas:['Geth','EELS'],extraPayloadOnly:'Ethrex',
      referenceBinary:reference.binarySha256,binarySha256,missingParentRejected:true,missingStateRejected:true,
      observation:result};
  } finally {rmSync(work,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [dir,n,provider,source,...extra]=process.argv.slice(2);
    assert.ok(dir && source);
    await preflight(resolve(dir),extra);
    console.log(JSON.stringify(await measure(resolve(dir),Number(n),provider,resolve(source),extra),null,2));
  }catch(error){
    console.error(reviewDiagnostic(error)??'INCOMPLETE. Check observer revision, cache, implementation pins, both executions and controls.');
    process.exitCode=1;
  }
}
