// One height band per source. Replay the local prefix before contacting
// a replacement. Never pass an account selector or an earlier query on.
import {Buffer} from 'node:buffer';
import {need} from '../state/trie.mjs';
import {unpack} from './recover.mjs';
import {bytes,encode,digest,rebuild,commitment,names} from './range-reader.mjs';
import {retainIntervals} from './segments.mjs';
import {splitAt,overlap} from './extend-range.mjs';

const same=(a,b)=>encode(a).equals(encode(b));
const pin=h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h)&&!/^0+$/.test(h);
const max=8<<20;
function joinBands(lots,i){
  const rows=[];
  let total=0;
  for(const {held} of lots){
    total+=held[i].length+(rows.length?1:0);
    need(total<=max,'joined file budget');
    if(rows.length)rows.push(Buffer.from('\n'));
    rows.push(held[i]);
  }
  return Buffer.concat(rows);
}

export function validatePlan(points,latest){
  need(Array.isArray(points)&&points.length>=2&&points.length<=8&&
    pin(latest)&&points.at(-1).reference===latest,'independent recent floor');
  let end=0;
  const tags=new Set();
  for(const p of points){
    const {settings,round,reference}=p;
    need(Number.isSafeInteger(settings.end)&&settings.end>end&&settings.end<=4096&&
      settings.origin===points[0].settings.origin&&settings.binding===points[0].settings.binding&&
      same(settings.roles,points[0].settings.roles),'different programs, parent or order');
    for(const h of [round,reference]){
      need(pin(h)&&!tags.has(h),'distinct rounds and reference pins');
      tags.add(h);
    }
    end=settings.end;
  }
  return digest(['caw/interval-route/1',points,latest]);
}

function trimmed(parts,low,end){
  const {blocks,batches}=unpack(parts.slice(1,3),end);
  const list=map=>{
    const lines=[];
    for(let h=low+1;h<=end;++h){
      const group=map.get(h);
      if(!group){need(map===batches,'header omitted');continue}
      need(group.length===1,'ambiguous height');
      lines.push(encode(group[0]));
    }
    const raw=lines.length?Buffer.concat(lines):encode([]);
    need(raw.length<=max,'ordinary file budget');
    return raw;
  };
  return [parts[0],list(blocks),list(batches),parts[3],parts[4]];
}

// Only the prior rows, never a result saved by another machine. The first
// interval is a regular range. Later ones must each pass their own proof.
export function inputPin(points,latest,past){
  const plan=validatePlan(points,latest);
  need(Array.isArray(past)&&past.length<points.length,'active band required');
  const end=points[past.length].settings.end,low=points[past.length-1]?.settings.end??0;
  return digest(['caw/interval-prefix/1',plan,low,end,past.map(group=>group.map(bytes))]);
}

export function routeFor(points,latest,past){
  const id=inputPin(points,latest,past);
  const earlier=past.map((held,i)=>({...points[i],held}));
  const {settings,round,reference}=points[past.length];
  const end=settings.end,stop=earlier.at(-1),low=stop?.settings.end??0;
  let previous=null;
  if(stop){
    if(earlier.length>1)retainIntervals(earlier,stop.reference);
    else rebuild(stop.held,stop.settings,stop.round,stop.reference);
    previous=[stop.held[0],joinBands(earlier,1),joinBands(earlier,2),stop.held[3],stop.held[4]];
  }
  function confirm(header){
    const {tip,...rest}=header;
    need(same(rest,settings)&&typeof tip==='string'&&/^0x[0-9a-f]{64}$/.test(tip)&&
      commitment(header,round)===reference,'different terminal observation');
  }
  function inspect(parts,opts){
    need(same(opts,settings)&&parts.length===names.length,'changed target');
    const {book,report,receipt}=rebuild(parts,settings,round,reference);
    if(previous)overlap(previous,parts,low,end);
    const held=trimmed(parts,low,end);
    const newest={settings,round,reference,held};
    if(stop){
      const result=retainIntervals([...earlier,newest],reference);
      need(result.record.stops.at(-1).result===receipt.result,
        'trim changed result');
    }else need(same(rebuild(held,settings,round,reference).book,book),'first interval changed');
    return {held,summary:{first:low+1,last:end,storagePoints:past.length+1,throughReceipts:report.receiptCount,
      checkedSlots:report.terminalSlots,more:end!==points.at(-1).settings.end,
      selectedNameRequested:false,referenceAuthenticated:false,independentCustody:false,
      builderOutageProved:false,transactionReplay:false,publicFinality:false,signingEnabled:false,release:false}};
  }
  return {id,settings,low,end,confirm,inspect,
    route:upstream=>previous?splitAt(low,previous,end,upstream):upstream,
    compare(parts,opts){return {...inspect(parts,opts).summary,scope:'LOCAL_STAGE_ONLY'}}};
}
