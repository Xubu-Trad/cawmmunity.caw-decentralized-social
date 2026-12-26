// Read-only recording for one independent execution + consensus operator.
// Public sources can only produce a separate diagnostic. No relay, supplied
// host, URL, account parameter, redirects, credentials or environment proxy.
import assert from 'node:assert/strict';
import {Agent,request} from 'node:http';
import {pathToFileURL} from 'node:url';
import {decode} from '../../independent/anchor.mjs';
import {fields} from '../../beacon/header.mjs';
import {proveSlots,word} from '../../../observer/state.mjs';
import {publicReader} from '../../../pilot/funding.mjs';
import {collect,inspect} from './operator.mjs';
import {reference,selection} from './holder-window.mjs';
import {boundary} from './execution-paths.mjs';
import {beacon,clock,stamp,encode,hash,open,store} from './collect.mjs';

const history='0x0000f90827f1c53a10cb7a02335b175320002935';
const historyCode='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const roots='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const rootsCode='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const schema='caw/sepolia/advance-source/1';
const address='127.0.0.1';
const portOK=p=>typeof p==='string'&&/^[1-9][0-9]{3,4}$/.test(p)&&+p>=1024&&+p<=65535;
const publicSources=['publicnode','tenderly'];
const privateSources=['holder-a','holder-b'];
const id=ref=>hash(encode(ref));
const positive=n=>Number.isSafeInteger(n)&&n>0;

export function local(port){
  assert(portOK(port),'explicit loopback port');
  const agent=new Agent({keepAlive:false,proxyEnv:{}});
  let next=0;
  async function rpc(method,params){
    assert(['eth_chainId','eth_syncing','eth_getBlockByNumber','eth_getProof'].includes(method),'method');
    const n=++next,body=encode({jsonrpc:'2.0',id:n,method,params});
    const res=await new Promise((yes,no)=>{
      const r=request({host:address,port:+port,path:'/',method:'POST',agent,
        signal:AbortSignal.timeout(8000),headers:{accept:'application/json',
          'content-type':'application/json','cache-control':'no-store','accept-encoding':'identity',
          'content-length':body.length}},yes);
      r.on('error',no);r.end(body);
    });
    try{
      assert(res.socket.remoteAddress===address&&res.statusCode===200&&
        /^application\/json(?:\s*;|$)/i.test(res.headers['content-type']||'')&&
        (res.headers['content-encoding']??'identity')==='identity','invalid local response');
      const pieces=[];
      let size=0;
      for await(const b of res){
        size+=b.length;assert(size<=1048576,'response too large');pieces.push(b);
      }
      assert(res.complete,'truncated local reply');
      const row=decode(Buffer.concat(pieces));
      assert(fields(row,'jsonrpc id result')&&row.jsonrpc==='2.0'&&row.id===n,'RPC response');
      return row.result;
    }finally{res.destroy()}
  }
  return {rpc,close:()=>agent.destroy()};
}

export function plan(peer,block,time){
  reference(peer);
  const now=boundary(block,block.hash,time),s=selection(peer,block,block.hash,time);
  const at=stamp(now.slot+1),i=at%8191;
  const slots=[...s.roots,word(i),word(i+8191)];
  assert(now.finalized===s.slot&&now.slot>peer.finalized&&new Set(slots).size===6,
    'fresh non-overlapping history required');
  return {...now,slots,blocks:s.blocks,seconds:[...s.seconds,at]};
}

export async function validate(peer,row,now,live){
  assert(fields(row,'schema network peer source began at head blocks roots client')&&
    row.schema===schema&&row.network===11155111&&row.peer===id(peer)&&typeof live==='boolean',
    'source shape');
  const {source,began,at,head,client}=row;
  const connected=privateSources.includes(source);
  assert((connected||publicSources.includes(source))&&positive(began)&&positive(at)&&positive(now)&&
    at>=began&&at-began<=90&&at<=now,'source or date');
  const p=plan(peer,head,began);
  assert(at<p.expires&&(!live||now<p.expires),'expired start');
  const state={stateRoot:p.stateRoot,executionHash:p.hash};
  const earlier=await proveSlots(state,async()=>row.blocks,history,historyCode,p.blocks);
  assert.equal(word(earlier(p.blocks[0])),peer.hash,'prior execution history');
  const read=await proveSlots(state,async()=>row.roots,roots,rootsCode,p.slots);
  const values=p.seconds.map((t,j)=>{
    assert(read(p.slots[2*j])===BigInt(t),'unoccupied or overwritten beacon timestamp');
    return word(read(p.slots[2*j+1]));
  });
  assert(values[0]===peer.root&&values[1]===peer.signedRoot&&beacon(values[2])&&
    new Set(values).size===3,'prior or new beacon conflict');
  const root=values[2];
  if(connected){
    const reading=inspect(client,now,!live);
    assert(client.began>=began&&client.at<=at&&reading.start.root===root&&
      reading.start.slot===p.slot&&reading.tip.slot===p.finalized,'client conflict');
  }else assert.equal(client,null,'public controls cannot supply local client records');
  return {slot:p.slot,root,finalized:p.finalized,height:p.number,hash:p.hash,
    stateRoot:p.stateRoot,expires:p.expires,connected};
}

export async function observe(peer,source,el,cl){
  const privatePair=privateSources.includes(source);
  assert(privatePair?portOK(el)&&portOK(cl)&&el!==cl:
    publicSources.includes(source)&&el===undefined&&cl===undefined,'explicit profile');
  const client=privatePair?local(el):null;
  const read=client?client.rpc:publicReader(source);
  const readBlock=async()=>{
    assert.equal(await read('eth_chainId',[]),'0xaa36a7','Sepolia');
    if(client)assert.equal(await read('eth_syncing',[]),false,'execution client syncing');
    const {transactions,withdrawals,uncles,size,totalDifficulty,...head}=
      await read('eth_getBlockByNumber',['finalized',false]);
    return head;
  };
  try{
    const began=clock(),head=await readBlock(),p=plan(peer,head,began);
    const point={blockHash:p.hash,requireCanonical:true};
    const blocks=await read('eth_getProof',[history,p.blocks,point]);
    const rootsProof=await read('eth_getProof',[roots,p.slots,point]);
    const consensus=client?await collect(cl):null;
    assert.deepEqual(await readBlock(),head,'finality changed during recording');
    const row={schema,network:11155111,peer:id(peer),source,began,at:clock(),head,blocks,
      roots:rootsProof,client:consensus};
    await validate(peer,row,clock(),true);
    assert(encode(row).length<=524288,'source size');
    return row;
  }finally{client?.close()}
}

export async function main(args){
  const [op,path,pin,source,output,el,cl]=args;
  assert(op==='--local'?args.length===7&&privateSources.includes(source):
    op==='--public-control'&&args.length===5&&publicSources.includes(source),'profile');
  const peer=reference(open(path,pin,1024));
  const row=await observe(peer,source,el,cl);
  const p=await validate(peer,row,clock(),true);
  return {scope:'UNAUTHENTICATED_OBSERVATION',slot:p.slot,root:p.root,height:p.height,hash:p.hash,
    sha256:store(output,encode(row)),independentCustody:false,initialTrustEstablished:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  main(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check local sync, finalized window, history and canonical proof availability.');
    process.exitCode=2;
  });
}
