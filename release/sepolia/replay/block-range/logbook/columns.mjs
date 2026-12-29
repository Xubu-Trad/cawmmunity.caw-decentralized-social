// Reconstruct the chain in reverse height order. A holder can leave the
// header service and later get receipts without asking it for state.
import {need} from '../state/trie.mjs';
import {ordinary} from '../state/pieces.mjs';
import {emptyRoot,inspectRows} from './receipts.mjs';
import {checkedHeader,checkedReceipts} from './acquire.mjs';
import {commitment,bytes,encode,digest,rebuild} from './range-reader.mjs';

const quantity=h=>'0x'+h.toString(16);
const same=(a,b)=>encode(a).equals(encode(b));
const ref=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)&&!/^0+$/.test(x);
const limit=8<<20;
export function columns(options,round,reference){
  need(ref(round)&&ref(reference)&&round!==reference,'distinct outside values');
  const {end,origin,roles}=options;
  const binding=digest(['caw/history-columns/1',options,round,reference]);
  const blocks=new Map(),groups=new Map(),pins=[];
  let target=null,later=1n<<64n,headers=0,receipts=0,count=0;
  const next=()=>({header:end-blocks.size,receipts:end-groups.size});
  const empty=n=>blocks.get(n)?.receiptsRoot===emptyRoot;
  function header(n,raw){
    need(n>0&&n===next().header&&!groups.size,'contiguous header band');
    if(n===end){
      need(commitment({...options,tip:raw.hash},round)===reference,'different outside tip');
    }
    const b=checkedHeader(raw,target??raw.hash,n,later,origin);
    const line=encode(b);
    need(line.length<=(1<<20)&&headers+line.length<=limit,'header budget');
    blocks.set(n,b);headers+=line.length;
    pins.push(bytes(line));
    target=b.parentHash;later=BigInt(b.timestamp);
    return line;
  }
  function receipt(n,raw){
    need(!next().header&&n>0&&n===next().receipts,'finish headers then contiguous receipts');
    const b=blocks.get(n),h=ordinary(b);
    let compact;
    if(empty(n)){
      need(Array.isArray(raw)&&raw.length===0,'nonempty answer at empty height');
      inspectRows(h,b.hash,n,[]);
      compact=[];
    }else compact=checkedReceipts(h,b.hash,n,raw);
    const line=encode(compact);
    need(line.length<=(1<<20)&&receipts+line.length<=limit,'receipt budget');
    groups.set(n,compact);receipts+=line.length;count+=compact.length;
    pins.push(bytes(line));
    return line;
  }
  function requireFull(){
    const cursor=next();
    need(cursor.header===0&&cursor.receipts===0&&target===origin,'incomplete history');
  }
  const mark=()=>digest(['caw/held-columns/1',binding,pins]);
  // Send only the fixed profile and proof reads to the last service.
  // No number, tx label or header from the first service is forwarded
  // as an individual receipt request to another one.
  function prior(){
    requireFull();
    const tip=blocks.get(end).hash;
    function confirm(o){
      const {tip:hash,...used}=o;
      need(hash===tip&&same(used,options),'different end or application');
    }
    function route(upstream){
      return async(method,p,expected)=>{
        need(Array.isArray(p),'ordinary parameters only');
        if(method==='eth_chainId'&&!p.length)return upstream(method,[]);
        if(method==='eth_getProof'&&p.length===3&&roles.some(([a])=>a===p[0])&&
          Array.isArray(p[1])&&!p[1].length&&p[2]===quantity(end))
          return upstream(method,[p[0],[],p[2]]);
        const n=Number(p[0]);
        need(blocks.has(n)&&quantity(n)===p[0],'height');
        if(method==='eth_getBlockByNumber'&&p.length===2&&p[1]===false)
          return structuredClone(blocks.get(n));
        need(method==='eth_getBlockReceipts'&&p.length===1&&expected===blocks.get(n).hash,'receipt set');
        return structuredClone(groups.get(n));
      };
    }
    function compare(parts,o){
      need(same(options,o),'application changed');
      const result=rebuild(parts,options,round,reference);
      need(result.report.receiptCount===count,'different receipt count');
      // The held rows, not just the heights or totals, have to survive
      // the transition to the ordinary five-file reader.
      const data=(m,skip)=>Buffer.concat([...m.values()].reverse()
        .filter(x=>!skip||x.length).map(encode));
      need(parts[1].equals(data(blocks,false))&&parts[2].equals(data(groups,true)),'history changed');
      const {scope,terminalSlots,fundedWriterTransfers,positiveFiveComponentTransfers,storagePoint}=result.report;
      return {...status('FIVE_FILES_RECHECKED'),readerScope:scope,terminalSlots,storagePoint,
        fundedWriterTransfers,positiveFiveComponentTransfers,allHeightsStorageChecked:false};
    }
    return {id:mark(),route,confirm,compare};
  }
  function status(stage){
    return {scope:'STAGED_LOCAL_COMPARE_ONLY',stage,headers:blocks.size,
      receiptHeights:groups.size,receipts:count,next:next(),
      terminalHeaderMatchesReference:blocks.size>0,referenceOriginProved:false,
      selectedNameRequested:false,independentCustody:false,eligibleForWitness:false,
      builderOutageProved:false,transactionReplay:false,publicFinality:false,
      signingEnabled:false,publicFunds:false,release:false};
  }
  async function fetch(column,through,rpc,store){
    need(['header','receipts'].includes(column)&&Number.isSafeInteger(through)&&through>0&&
      through<=end,'height bounds');
    if(column==='receipts')need(!next().header,'headers required');
    else need(!groups.size,'headers already complete');
    if(next()[column]<through)return status('ALREADY_HELD');
    need(await rpc('eth_chainId',[])==='0xaa36a7','unexpected chain profile');
    for(let n=next()[column];n>=through;--n){
      const line=column==='header'?
        header(n,await rpc('eth_getBlockByNumber',[quantity(n),false])):
        receipt(n,empty(n)?[]:await rpc('eth_getBlockReceipts',[quantity(n)],blocks.get(n).hash));
      await store(column,n,line);
    }
    return status('BAND_RECHECK_REQUIRED');
  }
  return {binding,next,header,receipt,fetch,prior,mark,status};
}
