// Test fixture only. Real historical beacon headers with invented client
// status, operator notes and sample times. Never use in a custody run.
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {mkdtempDisposableSync} from 'node:fs';
import {tree} from '../../beacon/header.mjs';
import {encode,open,stamp,store} from './collect.mjs';
import {reservation} from './interval.mjs';
import {check} from './guarded.mjs';

const file=k=>fileURLToPath(new URL(k,import.meta.url));
const next=k=>file('corroboration/'+k+'.json');
const heldPin='8b65d00fd585161c1681ad76d7124bd4718bea0bcbe10f84cdd21cc9ade48486';
const route='96da8311475ddf1ec4d81615d9bd795611aded9fc4413c02b7fddb22376ef5e8';
const real=open(next('when-recent'),heldPin);
const p=real.inputs;
const earlier=open(next('earlier'),route);
const initial=open(next('short'),p.beaconProof);
const source=open(next('origin'),p.observation);

export function api(message){
  return {execution_optimistic:false,finalized:true,data:{canonical:true,root:tree(message),
    header:{message,signature:'0x'+'00'.repeat(96)}}};
}
const chain={data:{genesis_time:'1655733600',genesis_fork_version:'0x90000069',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078'}};
function sample(before,after,at){
  const status={data:{head_slot:String(Math.floor((at-stamp(0))/12)),sync_distance:'0',
    is_syncing:false,is_optimistic:false,el_offline:false}};
  return {schema:'caw/sepolia/operator-observation/1',network:11155111,began:at,at,chain,
    before:status,after:status,first:api(after),last:api(after),selected:api(before)};
}

export function example(dir){
  const put=(name,x)=>{
    const path=join(dir,name+'.json');
    return [path,store(path,encode(x))];
  };
  const policy={schema:'caw/sepolia/observation-policy/1',network:11155111,
    earlierCustody:'1'.repeat(64),laterCustody:'2'.repeat(64),uncertaintySeconds:15};
  const held=initial.start.data.header.beacon;
  const a=sample(earlier.start.data.header.beacon,held,source.began-848);
  const b=sample(held,initial.tip.data.finalized_header.beacon,source.began-80);
  const live=[...put('policy',policy),p.prior,...put('left',a),...put('right',b)];
  const values=[policy,live[1],p.prior,a,live[4],b,live[6],source.began-40];
  const record=reservation(...values);
  const locked=[...put('reservation',record),...live];
  const args=['historical',...locked,next('earlier'),route,'-','-',file('origins.json'),p.policyPin,
    next('origin'),p.observation,file('header-source.json'),p.headerPin,next('header'),p.header,
    next('short'),p.beaconProof,next('parents'),p.parents];
  return {args,record,values,locked,prior:open(file('renewal/when-recent.json'),p.prior),
    a,b,earlier,initial,source,real,put};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const dir=mkdtempDisposableSync(join(tmpdir(),'observation-example-'));
  try{
    const {args}=example(dir.path);
    const {decision}=await check(['-','-',...args,'--history',...process.argv.slice(2)]);
    console.log(JSON.stringify({scope:'SIMULATED_OBSERVERS_ONLY',realOperatorInputs:0,decision},null,2));
  }catch{
    console.error('INCOMPLETE. Check the historical inputs and 35 period files.');
    process.exitCode=2;
  }finally{dir.remove()}
}
