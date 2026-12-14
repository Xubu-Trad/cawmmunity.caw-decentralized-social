// Explicit WebPKI and SPKI policy. No network on reopen. Keep the external
// fingerprint separately. The recorded TLS observations are NOT signatures.
import {execFileSync} from 'node:child_process';
import {createHash,X509Certificate} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {get} from 'node:https';
import {join,resolve} from 'node:path';
import {rootCertificates,checkServerIdentity} from 'node:tls';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {source,snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {enroll,pinned} from '../onboard/checkpoint.mjs';
import {read} from '../../observer/transport.mjs';
import {startCommittee} from '../../observer/finality.mjs';

const check=ok=>{if(!ok)throw Error('Incomplete external checkpoint');};
const now=()=>Math.floor(Date.now()/1000);
const sha=data=>createHash('sha256').update(data).digest('hex');
const digest=s=>typeof s==='string' && /^[a-f0-9]{64}$/.test(s);
const genesis=1655733600;
const validators='0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078';
const schema='community.caw/sepolia/web-pki/1';
const encode=x=>Buffer.from(JSON.stringify(x)+'\n');
const route='/eth/v1/beacon/';

function policy({authorities,consensus,execution,archive}){
  check(Array.isArray(authorities) && authorities.length===3 &&
    authorities.every(x=>digest(x.spkiSha256)) && new Set(authorities.map(x=>x.spkiSha256)).size===3);
  const origins=[...authorities.map(x=>x.origin),consensus,execution,archive].map(source);
  check(new Set(origins).size===6);
}

async function ask({origin,spkiSha256},path){
  const url=new URL(route+path,origin);
  const res=await new Promise((done,fail)=>{
    const req=get(url,{agent:false,ca:rootCertificates,rejectUnauthorized:true,minVersion:'TLSv1.2',
      signal:AbortSignal.timeout(18000),headers:{accept:'application/json','cache-control':'no-store'},
      checkServerIdentity(host,cert){
        const error=checkServerIdentity(host,cert);
        if(error)return error;
        const der=new X509Certificate(cert.raw).publicKey.export({type:'spki',format:'der'});
        if(host!==url.hostname || sha(der)!==spkiSha256)return Error('TLS identity changed');
      }},done);
    req.on('error',fail);
  });
  try{
    const cert=res.socket.getPeerX509Certificate();
    check(res.socket.authorized && sha(cert.publicKey.export({type:'spki',format:'der'}))===spkiSha256 &&
      res.statusCode===200 && !res.headers['content-encoding']);
    let data=Buffer.alloc(0);
    for await(const part of res){
      check(data.length+part.length<=16384);
      data=Buffer.concat([data,part]);
    }
    check(res.complete);
    return decode(data);
  }finally{res.destroy();}
}

function agreement(statements,at){
  check(Array.isArray(statements) && statements.length===2 && Number.isSafeInteger(at) && at<=now());
  const first=statements[0].data.finalized;
  check(typeof first.epoch==='string' && /^[1-9][0-9]{0,8}$/.test(first.epoch) &&
    typeof first.root==='string' && /^0x[a-f0-9]{64}$/.test(first.root));
  for(const statement of statements){
    const f=statement.data.finalized;
    // Checkpoint-only services can omit both optional flags. A separate
    // full node must positively attest all three status flags below.
    check(f.root===first.root && f.epoch===first.epoch &&
      (!Object.hasOwn(statement,'execution_optimistic') || statement.execution_optimistic===false) &&
      (!Object.hasOwn(statement,'finalized') || statement.finalized===true));
  }
  const slot=32*Number(first.epoch);
  check(at>=genesis+slot*12 && at<=genesis+slot*12+3600);
  return {slot,beacon:first.root};
}

function validate(record,bootstrap){
  policy(record);
  const {genesisResponses,statements,header,at}=record;
  check(record.schema===schema && Array.isArray(genesisResponses) && genesisResponses.length===3);
  for(const {data} of genesisResponses)check(data.genesis_time===String(genesis) &&
    data.genesis_validators_root===validators && data.genesis_fork_version==='0x90000069');
  const {slot,beacon}=agreement(statements,at);
  check(header.execution_optimistic===false && header.finalized===true && header.data.canonical===true &&
    header.data.root===beacon && header.data.header.message.slot===String(slot));
  const copy=structuredClone(bootstrap);
  copy.data.header.beacon=header.data.header.message;
  check(startCommittee(beacon,copy).base===slot && startCommittee(beacon,bootstrap).base===slot);
  return {slot,beacon,execution:bootstrap.data.header.execution_block_hash};
}

// This explicitly wraps #78's externally supplied root mode. Its label "node"
// means the external node set here. It does not imply a user-operated client.
export async function external(dir,externalFingerprint){
  const bytes=snapshot(join(dir,'external.json'),32768);
  check(digest(externalFingerprint) && sha(bytes)===externalFingerprint);
  const record=decode(bytes);
  const file=join(dir,'link.json'),receipt=join(dir,'receipt.json');
  const fingerprint=record.receiptSha256;
  const receiptBytes=snapshot(receipt,2048);
  check(sha(receiptBytes)===fingerprint);
  const {when,linkSha256}=decode(receiptBytes);
  check(when>=record.at && when-record.at<=180);
  const plan=snapshot(file);
  check(sha(plan)===linkSha256);
  const root=validate(record,decode(plan).bootstrap);
  return pinned(file,receipt,fingerprint,(link,mode)=>{
    check(mode==='node' && root.beacon===link.beacon && root.slot===link.checkpoint &&
      root.execution===link.execution);
    return {file,receipt,fingerprint,externalFingerprint,checkpoint:link.checkpoint,beacon:link.beacon,
      execution:link.execution,blocks:link.blocks,route:link.route,startingRoot:link.startingRoot,
      historicalLinkVerified:true,scope:'PINNED_EXTERNAL_OBSERVATION',
      operatorIndependenceEstablished:false,offlineTlsProof:false,signingEnabled:false};
  });
}

export async function acquire([flag,dir,a,ap,b,bp,c,cp,consensus,execution,archive,...targets]){
  check(flag==='--online' && dir && targets.length>=3 && targets.length<=6 &&
    targets.every(n=>/^[1-9][0-9]{0,14}$/.test(n)));
  const authorities=[[a,ap],[b,bp],[c,cp]].map(([origin,spkiSha256])=>({origin,spkiSha256}));
  const record={schema,authorities,consensus,execution,archive};
  policy(record);
  record.at=now();
  record.genesisResponses=await Promise.all(authorities.map(x=>ask(x,'genesis')));
  record.statements=await Promise.all(authorities.slice(0,2).map(x=>ask(x,'states/finalized/finality_checkpoints')));
  const {slot,beacon}=agreement(record.statements,record.at);
  record.header=await ask(authorities[2],'headers/'+slot);
  const bootstrap=await read(consensus+route+'light_client/bootstrap/'+beacon);
  const root=validate(record,bootstrap);
  mkdirSync(dir,{mode:0o700});
  const file=join(dir,'link.json');
  execFileSync(process.execPath,[fileURLToPath(new URL('../independent/anchor.mjs',import.meta.url)),
    'collect',beacon,root.execution,file,consensus,execution,...targets],
    {stdio:['ignore','pipe','pipe'],timeout:165000,maxBuffer:65536});
  check(now()-record.at<=180);
  const pin=await enroll(file,beacon,join(dir,'receipt.json'),'node');
  record.receiptSha256=pin.receiptSha256;
  const bytes=encode(record);
  writeFileSync(join(dir,'external.json'),bytes,{mode:0o600,flag:'wx',flush:true});
  return external(dir,sha(bytes));
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    const answer=args[0]==='verify' && args.length===3?await external(args[1],args[2]):await acquire(args);
    const {file,receipt,...publicFields}=answer;
    console.log(JSON.stringify(publicFields,null,2));
  }catch{
    console.error('INCOMPLETE. Check all TLS pins, epoch agreement, full-node status, proofs and clock. Never use a partial folder.');
    process.exitCode=1;
  }
}
