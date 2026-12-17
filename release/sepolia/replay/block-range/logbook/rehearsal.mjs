// Offline rehearsal using two loopback archives with different coverage.
// A listener is a transport fixture, not an externally operated custodian.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {input} from '../state/state.mjs';
import {unpack,recover,flags} from './recover.mjs';
import {reader,save,Missing} from './acquire.mjs';
import {transfer} from './verify.mjs';

const tally=()=>({headers:0,receipts:0,proofs:0});
export async function serve(records,index,beforeHeader,byHash=false){
  const counts=tally();
  let requests=0;
  const singles=new Map();
  if(byHash){
    for(const [n,[b]] of records.blocks){
      const rows=records.batches.get(n)?.[0]??[];
      for(const [i,tx] of b.transactions.entries())if(rows[i]){
        assert(!singles.has(tx));
        singles.set(tx,{...rows[i],transactionHash:tx});
      }
    }
  }
  const server=createServer(async(req,res)=>{
    try{
      assert.equal(req.method,'POST');assert.equal(req.url,'/');
      assert(!req.headers.cookie&&!req.headers.authorization);
      const parts=[];
      let bytes=0;
      for await(const b of req){
        assert((bytes+=b.length)<=1024);parts.push(b);
      }
      const {method,params,id}=JSON.parse(Buffer.concat(parts).toString());
      let result;
      requests++;
      if(method==='eth_chainId')result='0xaa36a7';
      else if(method==='eth_getBlockByNumber'&&params[1]===false){
        if(beforeHeader)await beforeHeader(Number(params[0]));
        result=records.blocks.get(Number(params[0]))?.[0];
        if(result)counts.headers++;
      }else if(byHash&&method==='eth_getTransactionReceipt'&&params.length===1){
        result=singles.get(params[0]);
        if(result)counts.receipts++;
      }else if(!byHash&&method==='eth_getBlockReceipts'){
        result=records.batches.get(Number(params[0]))?.[0];
        if(result)counts.receipts++;
      }else if(method==='eth_getProof'&&params[1]?.length===0){
        result=records.proofs.find(x=>x.address===params[0]);
        if(result)counts.proofs++;
      }else throw Error('unexpected request');
      const body={jsonrpc:'2.0',id};
      if(result===undefined)body.error={code:-32001,message:'unavailable'};
      else body.result=result;
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify(body));
    }catch{
      res.writeHead(400);res.end();
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const url='http://127.0.0.1:'+server.address().port;
  return {url,rpc:reader(byHash?'tx+'+url:url),counts,index,get requests(){return requests},stop:async()=>{
    const closed=once(server,'close');server.close();server.closeAllConnections();await closed;
  }};
}

function partition(files,end){
  const {blocks,batches,proofs}=unpack(files,end);
  assert.equal(proofs.length,4);
  return [0,1].map(i=>({
    blocks:new Map([...blocks].filter(([n])=>n%2===i)),
    batches:new Map([...batches].filter(([n])=>n%2!==i)),
    proofs:proofs.filter((_,n)=>n%2===i)
  }));
}
export async function exercise(folder,files,options,at){
  const split=partition(files,options.end);
  const sources=[];
  let report;
  try{
    for(const [i,piece] of split.entries())sources.push(await serve(piece,i));
    for(const one of sources){
      await assert.rejects(()=>save(folder,[one.rpc],options),err=>err instanceof Missing);
    }
    report=await save(folder,sources.map(s=>s.rpc),options);
  }finally{await Promise.all(sources.map(s=>s.stop()))}
  assert.equal(sources.length,2);
  assert(sources.every(s=>s.counts.headers>0&&s.counts.proofs===2&&s.counts.receipts>0));
  const output=['blocks','receipts','proofs'].map(x=>input(join(folder,x+'.ndjson')));
  const got=recover(output,options);
  transfer(got,at-1,at);
  // The withheld inventory is used for a comparison only after disconnect.
  const reference=recover(files,options);
  assert.deepEqual(got,reference);
  assert.deepEqual(JSON.parse(input(join(folder,'report.json'))),report);
  return {scope:'PARTIAL_RPC_REHEARSAL',height:got.end,receipts:got.receipts,oneSourceFailures:2,
    listenersClosed:true,reopenedViews:got.views.size,transferPreserved:true,
    sameOperator:true,sources:report.metrics,...flags};
}

export function example(){
  const file=k=>readFileSync(new URL('example/'+k,import.meta.url));
  const files=['blocks','receipts','proofs'].map(k=>file(k+'.ndjson'));
  const {tip,binding,end}=JSON.parse(file('pins.json'));
  const roles=JSON.parse(file('after.json'))[3].map(r=>r.slice(0,2));
  return [files,{end,tip,binding,points:[11,12],roles},12];
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [dest,mode,...extra]=process.argv.slice(2);
    let args;
    if(mode==='example'&&!extra.length)args=example();
    else{
      assert(mode==='trial'&&extra.length===6);
      const [tip,binding,rolesFile,...paths]=extra;
      const roles=JSON.parse(input(rolesFile));
      const points=[7,13,17,19,20,25,97,98,99,169,170];
      args=[paths.map(p=>input(p)),{end:170,tip,binding,points,roles},20];
    }
    const report=await exercise(dest,...args);
    console.log(JSON.stringify(report,null,2));
  }catch{
    console.error('INCOMPLETE. Check the original records, pins, fresh destination and loopback access.');
    process.exitCode=2;
  }
}
