// Private witness for a local trial. Late files or a cold port on a
// different network are not evidence that an earlier source went away.
import {need} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {compare} from './watch-core.mjs';
import {context,stages,audit,recordPin,fields,same} from './range-pair.mjs';
import {distinct,pin} from './custody-visit.mjs';
import {bytes,encode,digest} from './range-reader.mjs';

export const phases=Object.freeze(['start','online','closed','held','end']);
// Count of the ordinary range-session witness rows due *before* each reading.
const brackets=[0,2,2,5,6];
export const seal=row=>bytes(encode(row));
const safe=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const stamped=(a,b)=>a.end+a.error<b.begin-b.error;
const edge=r=>({begin:r.at,end:r.at,error:r.error});
export function boundary(phase){
  const i=phases.indexOf(phase);
  need(i>=0,'window phase');
  return brackets[i];
}

function policy(x){
  const {watch,prior,revision,mode,station,roster,ports,error}=x;
  compare(watch,prior);
  const {settings,round,tip,reference,seal:observation}=watch;
  distinct([station,roster,round,tip,reference,observation,settings.binding,settings.origin.slice(2)]);
  need(Array.isArray(ports)&&safe(ports.length,1,2)&&ports.every(n=>safe(n,1024,65535))&&
    new Set(ports).size===ports.length,'one or two designated local sources');
  need(safe(error,1,60000),'clock uncertainty in milliseconds');
  const plan=context(mode,revision,settings.end,round,reference,x.itinerary);
  const route=digest(['caw/local-window/1',plan,station,roster,ports,error,tip,observation,prior?.seal??null]);
  return {plan,route};
}

function history(x,phase){
  const {witness,pins}=x;
  const {plan,route}=policy(x);
  const n=boundary(phase);
  need(Array.isArray(witness)&&Array.isArray(pins)&&witness.length===n&&pins.length===n,
    'missing witness records');
  if(n){
    audit(witness,plan,pins.at(-1),stages[n-1]);
    distinct([route,plan,...pins]);
    need(witness.every((r,i)=>recordPin(r)===pins[i]),'outside witness records disagree');
  }
  return {plan,route};
}
function windowRow(x,row,expected,i,before,route){
  const {witness,ports,error,statement}=x;
  fields(row,'phase route witness previous begin tick end tock error live count statement');
  const pos=brackets[i];
  need(row.phase===phases[i]&&row.route===route&&row.error===error&&row.live===(i<2)&&
    row.count===ports.length&&row.previous===(before?seal(before):null)&&
    row.witness===(pos?recordPin(witness[pos-1]):null),'route, station, observer or phase changed');
  need(safe(row.begin,1600000000000,4102444800000)&&safe(row.end,row.begin,row.begin+60000)&&
    safe(row.tick,0,Number.MAX_SAFE_INTEGER-60001)&&safe(row.tock,row.tick,row.tick+60000),
    'invalid clock sample');
  need(Math.abs((row.end-row.begin)-(row.tock-row.tick))<=2*error,'unstable clock');
  if(before){
    need(stamped(before,row)&&before.tock<row.tick&&
      Math.abs((row.begin-before.end)-(row.tick-before.tock))<=2*error,'overlap, pause or clock jump');
    if(i===2)need(row.end-before.begin+2*error<=900000,'recheck service before cutoff');
  }
  if(pos)need(stamped(edge(witness[pos-1]),row),'too early or uncertain');
  if(pos<witness.length)need(stamped(row,edge(witness[pos])),'too late or uncertain');
  need(row.statement===(i===2?statement:null),'cutoff note changed');
  need(pin(expected)&&seal(row)===expected,'outside window record mismatch');
}
function validate(x,phase,rows,held){
  const {route}=history(x,phase);
  need(Array.isArray(held)&&Array.isArray(rows)&&held.length===rows.length,'missing independent copy');
  if(phase==='closed'||rows.length>=3){
    distinct([x.statement,x.station,x.roster,x.watch.reference,x.watch.seal,...held,...x.pins]);
  }else need(x.statement===null,'unexpected cutoff note');
  for(const [i,row] of rows.entries())windowRow(x,row,held[i],i,rows[i-1],route);
  if(x.witness.length>=3)need(x.witness[2].data===held[2],'cutoff not bound to witness chain');
  return route;
}

export function check(x,phase,rows,held){
  need(rows.length===phases.indexOf(phase)+1&&rows.length>0,'missing phase');
  validate(x,phase,rows,held);
  need(rows.at(-1).end-rows[0].begin+2*x.error<=86400000,'new round needed');
  return {scope:'LOCAL_ROUTE_OBSERVATIONS_ONLY',phase,mode:x.mode,
    blocks:x.watch.settings.end,priorBlocks:x.prior?.settings.end??0,
    designatedRoutes:x.ports.length,matchedHeaderRounds:Math.min(2,rows.length),
    refusalRounds:Math.max(0,rows.length-2),privateResultsCompared:phase==='end'?2:0,
    independentCustody:false,authenticatedOrigin:false,authenticatedClock:false,
    continuousOutageProved:false,builderOutageProved:false,eligibleForWitness:false,
    publicFinality:false,selectedNameRequested:false,approval:false,release:false,signingEnabled:false};
}

export async function sample(x,phase,rows,held,{clock,read,refused}){
  const i=phases.indexOf(phase);
  need(i>=0&&rows.length===i,'skip, overwrite or replay');
  const route=validate(x,phase,rows,held);
  const pos=brackets[i],previous=rows.at(-1);
  const {begin,tick}=clock();
  const {watch,ports,error}=x;
  const start={begin,error};
  need(!previous||stamped(previous,start)&&previous.tock<tick,'wait for local uncertainty');
  need(!pos||stamped(edge(x.witness[pos-1]),start),'wait for witness uncertainty');
  if(i===2)need(begin-previous.begin+2*error<=900000,'old service observation');
  for(const port of ports){
    if(i<2){
      const n='0x'+watch.settings.end.toString(16);
      need(await read(port,'eth_chainId',[])==='0xaa36a7','local chain number');
      const h=await read(port,'eth_getBlockByNumber',[n,false]);
      ordinary(h);
      need(h.number===n&&h.hash==='0x'+watch.tip,'wrong source tip');
    }else{
      // No JSON-RPC method is sent after the stop. An unrelated listener,
      // timeout or network reset is an incomplete observation.
      need(await refused(port)==='ECONNREFUSED','source still open or inconclusive');
    }
  }
  const {begin:end,tick:tock}=clock();
  const row={phase,route,witness:pos?recordPin(x.witness[pos-1]):null,
    previous:previous?seal(previous):null,begin,tick,end,tock,error,
    live:i<2,count:ports.length,statement:i===2?x.statement:null};
  const result=check(x,phase,[...rows,row],[...held,seal(row)]);
  return {row,result};
}
