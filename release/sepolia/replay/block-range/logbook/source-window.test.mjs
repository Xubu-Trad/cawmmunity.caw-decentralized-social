// The only source is the invented range already used by the pinned reader.
// No addresses, private records, live sockets or clocks from an operator.
import test from 'node:test';
import {duplexPair} from 'node:stream';
import {once} from 'node:events';
import {localServer,requests,sourceReader} from './source-socket.mjs';
import assert from 'node:assert/strict';
import {successive} from './photo-example.mjs';
import {collectRange} from './acquire.mjs';
import {recoverRange} from './recover.mjs';
import {anchor,bytes,encode,rebuild,digest,walk} from './range-reader.mjs';
import {observation,prepare} from './transfer-boundaries.mjs';
import {checkOrigin,prepareWindow} from './source-window.mjs';
import {project} from './reading-model.mjs';

const lines=x=>x.toString().trim().split('\n').map(s=>JSON.parse(s));
const samples=[11,12,15,16,17].map(h=>successive(h));
const [first]=samples,last=samples.at(-1);
const blocks=lines(last.held[1]),receipts=lines(last.held[2]),programs=lines(last.held[3]);
const request=(method,params,id=1)=>Buffer.from(JSON.stringify({method,params,jsonrpc:'2.0',id}));
const config={parent:last.settings.origin.slice(2),roles:last.settings.roles,
  first:11,earlier:blocks[10].hash,end:17,tip:blocks.at(-1).hash};
const groups=new Map();
for(const stop of samples){
  const head=lines(stop.held[1]).at(-1).hash;
  for(const p of lines(stop.held[4])){
    const keys=p.storageProof.map(s=>s.key);
    groups.set(JSON.stringify([p.address,keys,{blockHash:head,requireCanonical:true}]),p);
  }
}
const serve=(method,params)=>{
  const [n,keys]=params;
  if(method==='eth_chainId')return '0xaa36a7';
  if(method==='eth_getBlockByNumber'&&keys===false)return blocks[Number(n)-1];
  if(method==='eth_getBlockReceipts')return receipts.find(rs=>rs[0].blockNumber===n);
  if(method==='eth_getProof'){
    if(keys.length===0&&params[2]==='0x11')return programs.find(row=>row.address===n);
    return groups.get(JSON.stringify(params));
  }
  throw Error('unknown request');
};
function points({settings,held,round,reference}){
  const [,headers,,programs]=held;
  const tip=lines(headers).at(-1).hash.slice(2);
  return {settings,tip,round,reference,headers,programs,
    seal:digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)])};
}
const card=observation(points(first),points(last));
const call=({lookup})=>async(method,params)=>JSON.parse(lookup(request(method,params))).result;
const offline=async(history,rpc)=>{
  const answers=[];
  for(let i=0;i<3;i++){
    const step=walk(history,answers);
    if(step.complete)return Buffer.concat(answers.map(encode));
    for(const {method,params} of step.ask)answers.push(await rpc(method,params));
  }
  assert.fail('missing group');
};
async function take(rpc){
  const {files}=await collectRange([rpc],{...last.settings,tip:config.tip});
  const history=recoverRange(files,anchor(last.settings,files[0],files[2]));
  const ordinary=[encode('0xaa36a7'),...files,await offline(history,rpc)];
  const original=encode(rebuild(ordinary,last.settings,last.round,last.reference).receipt);
  const args={card,outside:bytes(card),ordinary,original,retained:bytes(original)};
  const plan=prepare(args),proofs=new Map();
  for(const n of plan.required)proofs.set(n,await offline(plan.state(n),rpc));
  const receipt=plan.inventory(proofs);
  return {args,proofs,receipt,pin:bytes(receipt)};
}
const reopen=({args,proofs,receipt,pin})=>prepare(args).restore(proofs,receipt,pin);
const state={calls:0,detached:false};
const window=await prepareWindow(config,async(m,p)=>{
  if(state.detached)throw Error('source offline');
  state.calls++;
  return structuredClone(serve(m,p));
});
state.detached=true;

test('preflight takes the whole book and exposes only the proved heights',()=>{
  assert.equal(window.summary.blocks,17);
  assert.equal(window.summary.proofHeights,5);
  assert.equal(window.summary.transfers,2);
  assert.equal(window.summary.liveForwarding,false);
  assert.equal(window.summary.release,false);
  assert.ok(state.calls>window.summary.requests);
});
test('two fresh reads finish without upstream access, then reopen with no source',async()=>{
  const before=state.calls,asked=[];
  const rpc=async(m,p)=>{asked.push([m,p]);return call(window)(m,p)};
  const a=await take(rpc),b=await take(rpc);
  assert.deepEqual(a.args.ordinary,b.args.ordinary);
  assert.deepEqual([...a.proofs.keys()],[11,12,15,16]);
  assert.ok(!JSON.stringify(asked).includes('mist'));
  assert.equal(state.calls,before);
  const result=reopen(a);
  assert.equal(result.summary.independentCustody,false);
  assert.equal(result.summary.posts,3);
  assert.deepEqual(result.summary.heights,[11,12,15,16,17]);
  assert.deepEqual(result.page(()=>'mist'),reopen(b).page(()=>'mist'));
  assert.deepEqual(result.summary.checkedSlots,[36,36,39,39,39]);
  b.proofs.delete(12);
  assert.throws(()=>reopen(b));
  assert.deepEqual(reopen(a).summary,result.summary);
});

test('the only accessible methods are the exact reviewed requests',()=>{
  const ask=lines(last.held[4])[0];
  const address=ask.address,keys=ask.storageProof.map(p=>p.key);
  const block={blockHash:config.tip,requireCanonical:true};
  const valid=request('eth_getProof',[address,keys,block],96);
  const {result,id}=JSON.parse(window.lookup(valid));
  assert.equal(id,96);
  assert.deepEqual(result,ask);
  for(const [m,p] of [
    ['eth_chainId',['mist']],['eth_getBalance',[address,'latest']],['eth_blockNumber',[]],
    ['eth_getBlockByNumber',['latest',false]],['eth_getBlockByNumber',['0x12',false]],
    ['eth_getBlockByNumber',['0x11',true]],['eth_getTransactionReceipt',[config.tip]],
    ['eth_getBlockReceipts',['0x0']],['eth_getProof',[address,[],'0xb']],
    ['eth_getProof',[address,[...keys,keys[0]],block]],['eth_getProof',[address,keys.slice(1),block]],
    ['eth_getProof',[address,keys,{...block,blockHash:blocks[1].hash}]],
    ['eth_getProof',[address,keys,{...block,requireCanonical:false}]],
    ['eth_getProof',[address,keys,{...block,user:'mist'}]],
    ['eth_getProof',['0x'+'ff'.repeat(20),keys,block]]
  ])assert.throws(()=>window.lookup(request(m,p)));
  const normal=request('eth_chainId',[]);
  for(const body of [Buffer.alloc(0),Buffer.alloc(4097),Buffer.from([0xff,0xff]),
    Buffer.from('['+normal+']'),Buffer.from('{"id":1,'+normal.toString().slice(1)),
    Buffer.from('{"extra":1,'+normal.toString().slice(1)),Buffer.from(' '+normal),
    ...[0,-1,97,1.1,'mist',null].map(n=>request('eth_chainId',[],n))])assert.throws(()=>window.lookup(body));
  const value=window.lookup(normal);value.fill(0);
  assert.equal(JSON.parse(window.lookup(normal)).result,'0xaa36a7');
});

test('missing proof, different retained chain, wrong height or reference stops preflight',async()=>{
  for(const [delta,mock] of [
    [{parent:'1'.repeat(64)},serve],[{first:13,earlier:blocks[12].hash},serve],
    [{earlier:blocks[11].hash},serve],[{tip:blocks[15].hash},serve],
    [{first:4},serve],[{end:4097},serve],
    [{},(m,p)=>m==='eth_chainId'?'0x1':serve(m,p)],
    [{},(m,p)=>m==='eth_getBlockReceipts'&&p[0]==='0xc'?[]:serve(m,p)],
    [{},(m,p)=>p[2]?.blockHash===blocks[11].hash?undefined:serve(m,p)],
    [{},(m,p)=>p[2]?.blockHash===blocks[15].hash?programs[0]:serve(m,p)]
  ])await assert.rejects(prepareWindow({...config,...delta},mock));
});

test('no half-window when the head or source changes at the end',async()=>{
  for(const mode of ['chain','header']){
    let n=0;
    await assert.rejects(prepareWindow(config,(m,p)=>{
      if(mode==='chain'&&m==='eth_chainId'&&++n>1)return '0x1';
      if(mode==='header'&&m==='eth_getBlockByNumber'&&p[0]==='0x11'&&++n>1)return blocks[15];
      return serve(m,p);
    }));
    assert.equal(n,2);
  }
});

test('uncommitted metadata is discarded and the source never receives a name selector',async()=>{
  const w=await prepareWindow(config,(m,p)=>{
    assert.doesNotMatch(JSON.stringify([m,p]),/mist|fern|https?:/i);
    const x=structuredClone(serve(m,p));
    if(m==='eth_getBlockReceipts'){
      for(const item of x){item.note='NEVER_COPY';for(const log of item.logs)log.note='NEVER_COPY'}
    }else if(m!=='eth_chainId'){
      x.note='NEVER_COPY';
      for(const row of x.storageProof??[])row.note='NEVER_COPY';
    }
    return x;
  });
  const held=await take(call(w));
  for(const raw of [...held.args.ordinary,...held.proofs.values()])assert.doesNotMatch(raw.toString(),/NEVER_COPY/);
  assert.equal(reopen(held).summary.fundedWriterTransfers,2);
});

// Use the real Node HTTP parser over local byte streams. No TCP or Unix
// listener starts during the portable tests.
async function exchange(body,edit=x=>x){
  const [client,socket]=duplexPair();
  socket.setTimeout=()=>socket;
  const service=localServer(window);
  const head='POST / HTTP/1.1\r\nHost: 127.0.0.1:18841\r\nContent-Type: application/json\r\n'+
    'Content-Length: '+body.length+'\r\nConnection: close\r\n\r\n';
  const chunks=[];
  client.on('data',p=>chunks.push(p));
  const result=once(client,'end',{signal:AbortSignal.timeout(4000)});
  service.emit('connection',socket);
  try{
    client.write(edit(head));client.write(body);
    await result;
    return Buffer.concat(chunks).toString();
  }finally{client.destroy();socket.destroy();service.close()}
}
test('normal compact read passes the HTTP parser with no cache and connection close',async()=>{
  const body=request('eth_chainId',[]);
  const raw=await exchange(body);
  assert.match(raw,/^HTTP\/1\.1 200/);
  assert.match(raw,/cache-control: no-store/i);
  assert.match(raw,/connection: close/i);
  assert.deepEqual(JSON.parse(raw.split('\r\n\r\n')[1]),{jsonrpc:'2.0',id:1,result:'0xaa36a7'});
});
test('deny browser, authentication, alternate host, path, media type and excess requests',async()=>{
  for(const edit of [
    s=>s.replace('POST /','GET /'),s=>s.replace('POST /','POST /other'),
    s=>s.replace('127.0.0.1','example.invalid'),s=>s.replace('18841','22'),
    s=>s.replace('application/json','text/plain'),
    ...['Origin: null','Cookie: session=a','Authorization: none','Proxy-Authorization: none',
      'Content-Encoding: gzip','Referer: https://example.invalid/'].map(v=>s=>s.replace('Host:',v+'\r\nHost:'))
  ])assert.match(await exchange(request('eth_chainId',[]),edit),/^HTTP\/1\.1 400/);
  const denied=await exchange(request('eth_chainId',['mist']));
  assert.match(denied,/^HTTP\/1\.1 400/);
  assert.doesNotMatch(denied,/mist|0xaa36a7/);
});

test('exhaustion and crossing the deadline during a partial request fail closed',async()=>{
  let t=0;
  const view={...window,summary:{requests:1}};
  let handle=requests(view,()=>t);
  async function send(advance=0){
    const raw=request('eth_chainId',[]);
    const req={method:'POST',url:'/',httpVersion:'1.1',complete:true,trailers:{},
      headersDistinct:{host:['127.0.0.1:18841'],'content-type':['application/json'],'content-length':[String(raw.length)]},
      async *[Symbol.asyncIterator](){yield raw.subarray(0,5);t+=advance;yield raw.subarray(5)}};
    let code;
    const res={setHeader(){},writeHead(n){code=n},end(){}};
    await handle(req,res);return code;
  }
  for(let i=0;i<35;i++)assert.equal(await send(),200);
  assert.equal(await send(),400);
  handle=requests(window,()=>t);
  assert.equal(await send(899999),200);
  assert.equal(await send(1),400);
  assert.equal(await send(),400);

});
test('the operator can supply a local unprivileged port only',()=>{
  for(const p of ['','0','22','1023','65536','1.5','01841','https://example.invalid','127.0.0.1:1234','1234/','-','1e4']){
    assert.throws(()=>sourceReader(p));
  }
});

test('held data keeps the writer and payee at the time distinct from the final holder',async()=>{
  const retained=await take(call(window));
  const {view}=reopen(retained).page(()=>'mist');
  assert.equal(view.epoch,'3');
  assert.deepEqual(view.checkpoints.map(p=>p.height),[11,12,15,16,17]);
  const like=view.actions.find(a=>a.kind==='like');
  const recaw=view.actions.find(a=>a.kind==='recaw');
  assert.notEqual(like.recipientAtAction,recaw.recipientAtAction);
  for(const e of [like,recaw]){
    assert.equal(e.recipientNow,view.owner);
    assert.notEqual(e.recipientAtAction,view.owner);
    assert.equal(BigInt(e.charge),BigInt(e.direct)+BigInt(e.pool));
  }
  assert.equal(new Set(view.posts.map(p=>p.originalWriter)).size,2);
  assert.ok(view.posts.every(p=>p.currentHolder===view.owner&&p.originalWriter!==view.owner));
  // References survive. This provider has no media method and cannot make
  // the two images or an absent parent appear.
  for(const p of view.posts){
    assert.ok(p.photo);
    assert.throws(()=>window.lookup(request('image',[p.photo])));
  }
  const {book,byName}=rebuild(retained.args.ordinary,last.settings,last.round,last.reference);
  const other=project(book,byName('fern'),last.settings.binding);
  // A receipt-only range has no proved transaction-to-reply association.
  // Calling the target missing would claim more than this source can show.
  assert.equal(other.linked,false);
  assert.ok(other.posts.some(p=>p.reference==='unchecked'&&p.replyTo===null&&p.body.startsWith('↳ ')));
  assert.ok(other.posts.every(p=>p.reference!=='linked'&&p.reference!=='missing'));
  const changed=structuredClone(card);
  changed[16]^=1;
  assert.throws(()=>reopen({...retained,args:{...retained.args,card:Buffer.from(changed)}}));
  const damaged=[...retained.args.ordinary];
  damaged[2]=Buffer.from(lines(damaged[2]).slice(1).map(x=>JSON.stringify(x)+'\n').join(''));
  assert.throws(()=>reopen({...retained,args:{...retained.args,ordinary:damaged}}));
});
test('rebuild a complete limited source through compact HTTP, then reopen the second local collection',async()=>{
  let count=0;
  const other=await prepareWindow(config,async(m,p)=>{
    const raw=await exchange(request(m,p));
    assert.match(raw,/^HTTP\/1\.1 200/);
    count++;
    return JSON.parse(raw.split('\r\n\r\n')[1]).result;
  });
  assert.equal(count,71);
  assert.equal(other.summary.requests,68);
  const checked=reopen(await take(call(other)));
  assert.equal(checked.summary.names,2);
  assert.equal(checked.summary.posts,3);
  assert.equal(checked.summary.receipts,24);
  assert.equal(checked.summary.selectorToProvider,false);
});

test('a failed preflight identifies the stopping stage without copying private details',async()=>{
  for(const [expected,change,source] of [
    ['EARLIER_POINT',{earlier:blocks[11].hash},serve],
    ['RECEIPTS_AND_HEADERS',{},(m,p)=>m==='eth_getBlockReceipts'?undefined:serve(m,p)],
    ['TRANSFER_PROOF',{},(m,p)=>p[2]?.blockHash===blocks[10].hash?undefined:serve(m,p)],
    ['TERMINAL_PROOF',{},(m,p)=>p[2]?.blockHash===config.tip?undefined:serve(m,p)]
  ]){
    const steps=[];
    await assert.rejects(prepareWindow({...config,...change},source,s=>steps.push(s)));
    assert.equal(steps.at(-1),expected);
    assert.ok(steps.every(s=>/^[A-Z_]{5,26}$/.test(s)));
    assert.ok(!steps.includes('LOCAL_ONLY'));
  }
});

test('self-run practice cannot be the source and synthetic sessions require explicit agreement',async()=>{
  const tag=t=>({extraData:'0x'+Buffer.from(t).toString('hex')});
  for(const label of ['CAW/DERIVED-PRACTICE/1','CAW-PRACTICE-UNSIGNED-1']){
    for(const paired of [true,false])assert.throws(()=>checkOrigin(tag(label),paired));
  }
  const session=tag('CAW/OFFLINE-UNSIGNED/1');
  assert.throws(()=>checkOrigin(session,false));
  assert.throws(()=>checkOrigin(blocks[0],true));
  checkOrigin(session,true);
  checkOrigin(blocks[0],false);
  await assert.rejects(prepareWindow({...config,paired:true},serve),/paired trial stops/);
  await assert.rejects(prepareWindow({...config,paired:'false'},serve),/paired trial stops/);
});
