// Witness only. Run in the SAME private Linux loopback namespace as the
// agreed disposable source listener(s), before, during and after the stop.
// A fresh empty namespace would make connection refusal meaningless.
import {createConnection} from 'node:net';
import {readFileSync,readlinkSync,readdirSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {reader} from './acquire.mjs';
import {saved} from './watch.mjs';
import {one,pin,put,encode,digest,privateDir} from './range-reader.mjs';
import {asymmetric,stages,same} from './range-pair.mjs';
import {boundary,phases,seal,sample,check} from './range-window-core.mjs';

const apart=(a,b)=>a!==b&&!a.startsWith(b+sep);
function packet(name){
  const raw=one(name,16384);
  const value=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(raw),16384);
  need(raw.equals(encode(value)),'changed observation');
  return value;
}
function isolated(){
  need(process.platform==='linux'&&!process.env.NODE_USE_ENV_PROXY&&
    !process.execArgv.includes('--use-env-proxy')&&!/--use-env-proxy/.test(process.env.NODE_OPTIONS??'')&&
    Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated local trial only');
}
function identity(roster){
  const boot=readFileSync('/proc/sys/kernel/random/boot_id','utf8');
  const network=readlinkSync('/proc/self/ns/net');
  need(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\n$/.test(boot)&&
    /[1-9a-f]/.test(boot)&&/^net:\[[1-9]\d{0,18}\]$/.test(network),'local workspace identity');
  return digest(['caw/observer-station/1',roster,boot,network]);
}
function refused(port){
  return new Promise(resolve=>{
    const socket=createConnection({host:'127.0.0.1',port,family:4});
    const done=result=>{socket.destroy();resolve(result)};
    socket.once('connect',()=>done('OPEN'));
    socket.once('error',e=>done(e.code));
    socket.setTimeout(3000,()=>done('INCONCLUSIVE'));
  });
}
const transport={
  clock:()=>({begin:Date.now(),tick:Number(process.hrtime.bigint()/1000000n)}),
  read:(n,m,args)=>reader('http://127.0.0.1:'+n)(m,args),
  refused
};

const attempt=(phase,station,previous,witness)=>
  digest(['caw/window-attempt/1',phase,station,previous,witness]);

export async function windowCommand(args){
  isolated();
  const [action,mode,revision,bound,list,room,log,pins,parent,roles,...tail]=args;
  const verify=action==='verify',phase=verify?'end':action;
  const n=boundary(phase),i=phases.indexOf(phase),count=verify?phases.length:i;
  need([6,12].includes(tail.length)&&/^[1-9]\d{0,4}$/.test(bound)&&
    /^[1-9]\d{3,4}(?:,[1-9]\d{3,4})?$/.test(list),'observer arguments');
  const ports=list.split(',').map(Number);
  const points=[tail.slice(0,6),...(tail.length>6?[tail.slice(6)]:[])];
  const folders=[room,log,pins,...points.map(p=>p[3])];
  const files=[parent,roles,...points.flatMap(p=>[p[1],p[2],p[4],p[5]])];
  for(const a of [...folders,...files]){
    need(a.length<1600&&resolve(a)===a&&!/[\x00-\x1f\x7f]/.test(a),'absolute private paths');
  }
  for(const a of folders)privateDir(a);
  need(folders.every((d,k)=>folders.every((p,j)=>j===k||apart(p,d)))&&
    [room,log,...folders.slice(3)].every(d=>files.every(f=>apart(f,d))),'separate private folders');
  const readPin=name=>pin(join(pins,name+'.pin'));
  const inputs=()=>{
    const roster=readPin('roster');
    const station=verify?pin(join(room,'station.pin')):identity(roster);
    if(i)need(station===pin(join(room,'station.pin')),'changed network or boot');
    const watch=saved(parent,roles,points[0]);
    const prior=points[1]?saved(parent,roles,points[1]):null;
    const witness=n?packet(join(log,stages[n-1]+'.json')):[];
    const x={watch,prior,revision,mode,station,roster,ports,error:+bound,
      itinerary:asymmetric(mode)?readPin('itinerary'):undefined,
      statement:i>=2?readPin('cutoff'):null,witness,pins:stages.slice(0,n).map(readPin)};
    const history=phases.slice(0,count);
    const rows=history.map(p=>packet(join(room,p+'.json')));
    const held=history.map(p=>readPin(p));
    need(history.every((p,j)=>pin(join(room,p+'.pin'))===held[j]),'changed private log');
    need(rows.every(r=>pin(join(room,r.phase+'.attempt'))===
      attempt(r.phase,station,r.previous,r.witness)),'attempt record');
    return {x,rows,held};
  };
  const expected=[...(count?['station.pin']:[]),
    ...phases.slice(0,count).flatMap(p=>[p+'.attempt',p+'.json',p+'.pin'])];
  need(same(readdirSync(room).sort(),expected.sort()),'incomplete, reused or later workspace');
  const first=inputs();
  if(verify)return check(first.x,phase,first.rows,first.held);
  // Write once, before any connection attempt. On interruption or a live
  // service after the declared stop, leave this directory INCOMPLETE.
  const path=join(room,phase+'.attempt');
  let marked=false;
  const once=fn=>(...args)=>{
    if(!marked){
      const hash=attempt(phase,first.x.station,first.held.at(-1)??null,first.x.pins.at(-1)??null);
      put(path,Buffer.from(hash+'\n'));
      marked=true;
    }
    return fn(...args);
  };
  const {row}=await sample(first.x,phase,first.rows,first.held,
    {clock:transport.clock,read:once(transport.read),refused:once(transport.refused)});
  isolated();
  const {x,rows,held}=inputs();
  const result=check(x,phase,[...rows,row],[...held,seal(row)]);
  need(marked&&pin(path)===attempt(phase,x.station,row.previous,row.witness),'changed attempt');
  const mark=(k,s)=>put(join(room,k+'.pin'),Buffer.from(s+'\n'));
  if(!i)mark('station',x.station);
  const target=join(room,phase+'.json');
  put(target,encode(row));
  need(same(row,packet(target)),'write mismatch');
  mark(phase,seal(row));
  return result;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  windowCommand(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Keep the evidence. Check the local station, observer, service, time and witness order.');
    process.exitCode=2;
  });
}
