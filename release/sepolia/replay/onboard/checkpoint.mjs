// The operator receives a recent finalized beacon root from their own synced
// node, or a signature from an independently chosen checkpoint publisher.
// Neither the archive nor the historical verifier supplies that authority.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {closeSync,fsyncSync,mkdtempSync,openSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode,verifyLink} from '../independent/anchor.mjs';

const {ed25519}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('@noble/curves/ed25519');
const genesis=1655733600;
const validators='0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078';
const schema='community.caw/sepolia/checkpoint/1';
const check=ok=>{if(!ok)throw Error('Checkpoint unavailable');};
const sha=b=>createHash('sha256').update(b).digest('hex');
const now=()=>Math.floor(Date.now()/1000);
const stamp=slot=>genesis+12*slot;
const encode=value=>Buffer.from(JSON.stringify(value)+'\n');
const hex=(x,n)=>typeof x==='string' && x.length===n && /^[a-f0-9]+$/.test(x);

export function statement({checkpoint,beacon,execution}){
  return encode([schema,11155111,validators,checkpoint,beacon,execution]);
}

function authenticate(link,mode,key,signature,when){
  check(['observe','node','publisher'].includes(mode) && Number.isSafeInteger(when) &&
    when>=stamp(link.checkpoint) && when<=now());
  if(mode!=='observe')check(when-stamp(link.checkpoint)<=3600);
  if(mode==='publisher'){
    check(hex(key,64) && hex(signature,128));
    const point=ed25519.ExtendedPoint.fromHex(key,false);
    check(!point.isSmallOrder() && point.isTorsionFree() && point.toHex()===key &&
      ed25519.verify(signature,statement(link),key,{zip215:false}));
  }else check(key===null && signature===null);
}

async function frozen(file,beacon,use){
  const bytes=snapshot(file);
  const execution=decode(bytes).bootstrap.data.header.execution_block_hash;
  const dir=mkdtempSync(join(tmpdir(),'caw-pin-'));
  try{
    const path=join(dir,'link.json');
    writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
    const link=await verifyLink(beacon,execution,path);
    return await use(link,sha(bytes),path);
  }finally{rmSync(dir,{force:true,recursive:true});}
}

const record=(link,linkSha256,mode,key,signature,when)=>encode({
  schema,mode,when,key,signature,slot:link.checkpoint,beacon:link.beacon,execution:link.execution,linkSha256
});

// Create once. Keep the returned hash separately in the operator's custody.
// Existing receipts only authorize replay of the exact historical link.
export async function enroll(file,beacon,destination,mode,key=null,signature=null){
  return frozen(file,beacon,(link,digest)=>{
    const when=now();
    authenticate(link,mode,key,signature,when);
    const bytes=record(link,digest,mode,key,signature,when);
    const fd=openSync(destination,'wx',0o600);
    try{writeFileSync(fd,bytes);fsyncSync(fd);}finally{closeSync(fd);}
    return {mode,slot:link.checkpoint,beacon,execution:link.execution,receiptSha256:sha(bytes),
      publisherSignatureVerified:mode==='publisher',operatorIndependenceEstablished:false,
      externalTrustRequired:true,signingEnabled:false};
  });
}

export async function pinned(file,receipt,fingerprint,use){
  const bytes=snapshot(receipt,2048);
  check(hex(fingerprint,64) && sha(bytes)===fingerprint);
  const {beacon,mode,key,signature,when}=decode(bytes);
  return frozen(file,beacon,(link,digest,path)=>{
    check(record(link,digest,mode,key,signature,when).equals(bytes));
    authenticate(link,mode,key,signature,when);
    return use(link,mode,path);
  });
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,file,beacon,receipt,...args]=process.argv.slice(2);
    check(receipt && args.length===(mode==='publisher'?2:0));
    console.log(JSON.stringify(await enroll(file,beacon,receipt,mode,...args),null,2));
  }catch{
    console.error('INCOMPLETE. Check the external root or publisher signature, local clock, evidence and new receipt path.');
    process.exitCode=1;
  }
}
