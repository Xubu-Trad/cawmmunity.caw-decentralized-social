// No trust is inherited from the replay archive. First collect and persist
// the CL choice. Then run the existing enrollment unmodified and compare.
import {get} from 'node:https';
import {checkServerIdentity,rootCertificates} from 'node:tls';
import {X509Certificate} from 'node:crypto';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {isDeepStrictEqual as equal} from 'node:util';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {origin,schema,pin,fields,readHeader,clock,before,check} from './header.mjs';
import {inspect,verifySource} from '../accounts/sources.mjs';
import {sha} from '../diverse/engines.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';

const now=()=>Math.floor(Date.now()/1000);
const reader=fileURLToPath(new URL('../accounts/sources.mjs',import.meta.url));
const key=cert=>sha(cert.publicKey.export({type:'spki',format:'der'}));
const save=(dir,name,data)=>{
  const b=Buffer.from(JSON.stringify(data)+'\n');
  writeFileSync(join(dir,name),b,{mode:0o600,flag:'wx',flush:true});
  return sha(b);
};
export const pinned=(file,digest,limit=16384)=>{
  const b=snapshot(file,limit);
  check(pin(digest)&&sha(b)===digest,'file pin');
  return decode(b);
};

async function read(name,tlsPin){
  check(pin(tlsPin) && /^(genesis|headers\/(?:finalized|[1-9][0-9]{0,14}))$/.test(name),'unknown request');
  const url=new URL('/eth/v1/beacon/'+name,origin);
  const response=await new Promise((resolve,reject)=>{
    const req=get(url,{ca:rootCertificates,agent:false,minVersion:'TLSv1.2',
      rejectUnauthorized:true,signal:AbortSignal.timeout(15000),
      headers:{accept:'application/json','cache-control':'no-store'},
      checkServerIdentity(host,cert){
        return checkServerIdentity(host,cert) || (host===url.hostname &&
          key(new X509Certificate(cert.raw))===tlsPin ? undefined : Error('beacon identity'));
      }},resolve);
    req.on('error',reject);
  });
  try{
    check(response.socket.authorized && key(response.socket.getPeerX509Certificate())===tlsPin,'TLS pin');
    check(response.statusCode===200 && !response.headers['content-encoding'],'beacon response');
    const chunks=[]; let size=0;
    for await(const part of response){
      check((size+=part.length)<=16384,'large header');
      chunks.push(part);
    }
    check(response.complete,'partial header');
    return decode(Buffer.concat(chunks));
  } finally { response.destroy(); }
}

export function separate(config,tlsPin){
  inspect(config);
  const other=[config.recent,config.older,...config.authorities];
  check(pin(tlsPin) && other.every(x=>x.spki!==tlsPin) &&
    ![...other.map(x=>new URL(x.origin||x.url).origin),config.beacon,config.execution,config.archive]
    .includes(origin),'shared transport');
}

export function match(first,head,source,prior,link,proof,at){
  const {tip,start,child}=before(first,at);
  check(first.at<=source.at && source.at-first.at<=120 && at>=source.at && at-first.at<=480,
    'collection window');
  clock(tip,at);
  const older=readHeader(prior);
  const {checkpoint,beacon,priorSlot,priorRoot,descendant}=head;
  check(start.slot===checkpoint && start.root===beacon && descendant.confirmedAncestor===beacon &&
    Number(source.epoch.slotNumber)===checkpoint && Number(source.child.slotNumber)===child.slot &&
    source.epoch.parentBeaconBlockRoot===start.message.parent_root &&
    source.child.parentBeaconBlockRoot===start.root && equal(start.message,link.bootstrap.data.header.beacon),
    'starting checkpoint disagreement');
  check(older.slot===priorSlot && older.root===priorRoot && older.slot<start.slot,'prior disagreement');
  check(tip.slot===descendant.slot && tip.root===descendant.beacon &&
    equal(tip.message,proof.update.data.finalized_header.beacon) &&
    Number(source.tip.slotNumber)+1===tip.slot && source.tip.hash===descendant.hash &&
    Number(source.tip.number)===descendant.block,'signed descendant disagreement');
  return {checkpoint,beacon,priorSlot,priorRoot,descendant,committeeRotations:head.committeeRotations,
    minimumParticipants:head.minimumParticipants};
}

export async function verify({configFile,configSha256,tlsPin,dir,digest,periods,slot,root}){
  const config=pinned(configFile,configSha256,8192);
  separate(config,tlsPin);
  const m=pinned(join(dir,'bundle.json'),digest,1024);
  check(fields(m,'schema configSha256 first sourceSha256 pin prior at') && m.schema===schema &&
    m.configSha256===configSha256 && Number.isSafeInteger(m.at) && m.at<=now(),'bundle');
  const first=pinned(join(dir,'first.json'),m.first);
  check(first.spki===tlsPin,'beacon key');
  const {start}=before(first,m.at);
  // Always require an explicit checkpoint after restart. The caller controls
  // this comparison. Reading these values from the bundle adds no trust.
  check(slot===String(start.slot) && root===start.root,'outside checkpoint disagreement');
  const prior=pinned(join(dir,'prior.json'),m.prior);
  const location=join(dir,'sources');
  const options={configFile,configSha256,dir:location,periods,pin:m.pin,sourceSha256:m.sourceSha256};
  const auth=await verifySource(options);
  const file=(name,hash)=>pinned(join(location,'head',name),hash,1048576);
  const obs=file('checkpoint.json',m.pin);
  const source=pinned(join(location,'source.json'),m.sourceSha256,32768);
  const link=file('link.json',obs.files['link.json']);
  const proof=file('bridge/finality.json',obs.files['bridge/finality.json']);
  const receipt=file('receipt.json',obs.files['receipt.json']);
  check(m.at>=receipt.when,'checkpoint timeline');
  const values=match(first,auth.report,source,prior,link,proof,m.at);
  const report={scope:'HISTORICAL_SEPOLIA',result:'PASS_WITHIN_SCOPE',digest,first:m.first,
    ...values,origin,observedAt:first.at,completedAt:m.at,offlineTlsProof:false,
    operatorIndependenceEstablished:false,trustlessBootstrap:false,signingEnabled:false,
    publicFundedAccountVerified:false};
  return {options,report,verified:auth.report};
}

async function collect(args){
  const {configFile,configSha256,tlsPin,dir,periods}=args;
  const config=pinned(configFile,configSha256,8192);
  separate(config,tlsPin);
  const request=path=>read(path,tlsPin);
  const chain=await request('genesis');
  const finalized=await request('headers/finalized');
  const slot=clock(readHeader(finalized),now());
  const checkpoint=await request('headers/'+slot);
  const child=await request('headers/'+(slot+1));
  const record={schema,origin,spki:tlsPin,chain,finalized,checkpoint,child,at:now()};
  const {start}=before(record,now());
  mkdirSync(dir,{mode:0o700});
  const first=save(dir,'first.json',record);
  console.error('Observed checkpoint',slot,start.root,'first digest',first);
  const location=join(dir,'sources');
  execFileSync(process.execPath,[reader,'--online',configFile,configSha256,location,periods],
    {stdio:['ignore','ignore','inherit'],timeout:310000});
  const source=snapshot(join(location,'source.json'),32768);
  const priorSlot=decode(source).earlier.slot;
  check(Number.isSafeInteger(priorSlot) && priorSlot>0 && priorSlot<slot,'prior slot');
  const prior=save(dir,'prior.json',await request('headers/'+priorSlot));
  const pin=sha(snapshot(join(location,'head','checkpoint.json'),1048576));
  const digest=save(dir,'bundle.json',{schema,configSha256,first,sourceSha256:sha(source),pin,prior,at:now()});
  // The live path compares its own directly observed checkpoint. No user
  // endorsement, control of the network or authority to sign is inferred.
  const applied=await verify({...args,digest,slot:String(slot),root:start.root});
  clock(readHeader(finalized),now());
  return applied;
}

export function parse(argv){
  const [configFile,configSha256,tlsPin,dir,periods,digest,slot,root,...extra]=argv;
  check(argv.length===8 && !extra.length && periods && dir,'verify arguments');
  return {configFile,configSha256,tlsPin,dir,periods,digest,slot,root};
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,...argv]=process.argv.slice(2);
    let outcome;
    if(mode==='--online'){
      check(argv.length===5,'collection arguments');
      const [configFile,configSha256,tlsPin,dir,periods]=argv;
      outcome=await collect({configFile,configSha256,tlsPin,dir,periods});
    }else{
      check(mode==='verify','unknown mode');
      outcome=await verify(parse(argv));
    }
    console.log(JSON.stringify(outcome.report,null,2));
  }catch(err){
    console.error('INCOMPLETE.',err.code || String(err.message).split('\n')[0].slice(0,84));
    process.exitCode=1;
  }
}
