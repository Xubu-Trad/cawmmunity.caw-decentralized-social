import {parseBoundedJson, BOUNDED_JSON_LIMITS} from '../../../public/bounded-json.mjs';
import {verifySepoliaHeader} from './headers.mjs';

// Restricted to public, read-only JSON-RPC calls. The caller never supplies a URL.
export const PROVIDERS = Object.freeze([
  'https://ethereum-sepolia-rpc.publicnode.com',
  'https://rpc.sepolia.ethpandaops.io'
]);
const alternate = Object.freeze([PROVIDERS[0],'https://sepolia.gateway.tenderly.co']);
function providerPair(choice) {
  if (choice==='panda') return PROVIDERS;
  if (choice==='tenderly') return alternate;
  throw new Error('Unknown provider pair');
}
export const GENESIS = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9';
const observationVersion = 'caw-sepolia-observation-1';
const methods = new Set(['eth_chainId','eth_getBlockByNumber','eth_getTransactionReceipt',
  'eth_getRawTransactionByHash','eth_getCode','eth_call']);
const quantityOf = n => '0x' + n.toString(16);
const unixTime = () => Math.floor(Date.now()/1000);

async function readJson(reply) {
  const max = BOUNDED_JSON_LIMITS.maxBytes;
  const reader = reply.body?.getReader();
  if (!reader) throw new Error('Empty RPC response');
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let text = '', size = 0;
  try {
    if (!reply.ok || reply.redirected) throw new Error('RPC unavailable');
    if (Number(reply.headers.get('content-length')) > max) throw new Error('RPC size');
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      if ((size += value.length) > max) throw new Error('RPC size');
      text += decoder.decode(value,{stream:true});
    }
    return parseBoundedJson(text + decoder.decode());
  } finally {
    reader.cancel().catch(()=>{});
  }
}

export function readOnlyViews(request = globalThis.fetch, choice='panda') {
  return providerPair(choice).map(url => {
    let nextId = 0;
    return async (method,params) => {
      if (!methods.has(method) || !Array.isArray(params)) throw new Error('Unsupported read');
      const id = ++nextId;
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(),12000);
      let reason = 'Connection unavailable or blocked by the browser.';
      try {
        const reply = await request(url,{
          method:'POST', headers:{'Content-Type':'application/json'},
          credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
          signal:controller.signal,body:JSON.stringify({jsonrpc:'2.0',id,method,params})
        });
        reason = reply.ok ? 'Invalid, incomplete or oversized JSON.' :
          'HTTP '+reply.status+(reply.status===429?' · rate limit. Wait or change the provider pair.':'.');
        const obj = await readJson(reply);
        reason = Number.isSafeInteger(obj?.error?.code) ? 'RPC error '+obj.error.code+'.' :
          'Invalid JSON-RPC envelope or missing result.';
        if (obj?.jsonrpc!=='2.0' || obj.id!==id || Object.keys(obj).length!==3 ||
            !Object.hasOwn(obj,'result') || obj.result==null) throw new Error('RPC envelope');
        return obj.result;
      } catch {
        // Never render remote errors, reflected request data or HTML.
        throw new Error(new URL(url).hostname + ' could not supply a valid ' + method + ' response. '+
          (controller.signal.aborted?'Request timed out.':reason));
      } finally { clearTimeout(timer); }
    };
  });
}

// Keep only the header. The transaction and withdrawal lists are not verified here.
function compact(block) {
  const {size,totalDifficulty,transactions,withdrawals,uncles,...header} = block;
  return header;
}
function pair(header,parent,now) {
  const head = verifySepoliaHeader(header,{now});
  const previous = verifySepoliaHeader(parent,{now,number:head.number-1,hash:head.parentHash,maxAgeSeconds:now});
  if (previous.timestamp>=head.timestamp) throw new Error('Invalid parent time');
  return head;
}
export async function observeCheckpoint({choice='panda',views = readOnlyViews(globalThis.fetch,choice), clock = unixTime} = {}) {
  const sources=providerPair(choice);
  if (views.length!==2 || views[0]===views[1]) throw new Error('Two separate views required');
  // Wait for each pair before advancing. A failed provider cannot leave the
  // other one fetching more blocks after the UI has reported a failed run.
  const both = async (method,params) => {
    const replies = await Promise.allSettled(views.map(async rpc=>rpc(method,params)));
    const failed = replies.find(r=>r.status==='rejected');
    if (failed) throw failed.reason;
    return replies.map(r=>r.value);
  };
  const readBlock = tag => both('eth_getBlockByNumber',[tag,false]);
  if ((await both('eth_chainId',[])).some(id=>id!=='0xaa36a7')) throw new Error('Unexpected chain ID');
  if ((await readBlock('0x0')).some(g=>g.number!=='0x0' || g.hash!==GENESIS)) throw new Error('Unexpected genesis');
  const tagged = await readBlock('finalized');
  const now = clock();
  const [a,b] = tagged.map(block=>verifySepoliaHeader(block,{now}));
  if (a.hash!==b.hash || a.number!==b.number) throw new Error('Finalized reports differ. Heights '+a.number+' and '+b.number+'. Retry later.');
  const parents = await readBlock(quantityOf(a.number-1));
  const rereads = await readBlock(quantityOf(a.number));
  rereads.forEach((reread,i) => {
    verifySepoliaHeader(reread,{now,number:a.number,hash:a.hash});
    pair(reread,parents[i],now);
  });
  const observedAt = clock();
  if (observedAt < now) throw new Error('Clock moved backwards');
  pair(tagged[0],parents[0],observedAt);
  return {
    format:observationVersion,chainId:11155111,genesis:GENESIS,observedAt,
    sources:[...sources],tag:'finalized',number:a.number,hash:a.hash,profile:a.profile,
    header:compact(tagged[0]),parent:compact(parents[0]),
    consensusVerified:false,finalityVerified:false,executionVerified:false,
    deploymentEnabled:false
  };
}

// A separately reviewed checkpoint must actually be in the checked pair.
// An older height alone does not establish ancestry.
export function requireObservedCheckpoint(observation,target) {
  if (!Number.isSafeInteger(target?.number) || ![observation.header,observation.parent]
      .some(block=>Number(block.number)===target.number && block.hash===target.hash))
    throw new Error('Reviewed checkpoint is outside the observed header pair or its hash differs');
}

// Recompute only the two hashes and their link, with age relative to the recorded time.
// A file cannot establish who served it or when. No file is accepted as a release pin.
export function checkSavedObservation(data) {
  const {header,parent,observedAt} = data;
  const head = pair(header,parent,observedAt);
  if (data.format!==observationVersion || data.chainId!==11155111 || data.genesis!==GENESIS ||
      data.tag!=='finalized' || ![PROVIDERS,alternate].some(pair=>JSON.stringify(data.sources)===JSON.stringify(pair)) ||
      data.number!==head.number || data.hash!==head.hash || data.profile!==head.profile ||
      [data.consensusVerified,data.finalityVerified,data.executionVerified,data.deploymentEnabled]
        .some(flag=>flag!==false)) throw new Error('Invalid observation metadata');
  return {number:head.number,hash:head.hash,parentHash:head.parentHash,headerPairVerified:true,
    sourceVerified:false,observationTimeVerified:false,finalityVerified:false,deploymentEnabled:false};
}
