// Run manually in a loopback-only Linux namespace, with no live RPC.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {networkInterfaces} from 'node:os';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {sample} from './payload-fixture.mjs';
import {connection,take} from './payload-fetch.mjs';

assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolate network and enable loopback');
const base=JSON.parse(readFileSync(new URL('./renewal/short.json',import.meta.url))).execution;
const {blocks,current,now}=sample(base,true);
const latest=blocks[0],low=blocks.at(-1);
const host='127.0.0.1',chain='eth_chainId',final='eth_getBlockByNumber',previous='eth_getBlockByHash';
const wants=[[chain,[]],[final,['finalized',false]],...blocks.slice(1).map(b=>[previous,[b.hash,false]]),
  [final,['finalized',false]],[chain,[]]];
const wrong=[
  [302,'{}',{location:'/do-not-follow'}],[503,'{}'],[206,'{}'],
  [200,'{}',{'content-type':'text/plain'}],[200,'{}',{'content-encoding':'br'}],
  [200,'\ufeff{}'],[200,Buffer.from([0xff])],[200,' '.repeat(1048577)],
  [200,'{"jsonrpc":"2.0","id":1,"result":"0xaa36a7"}'],
  [200,({id})=>JSON.stringify({id,jsonrpc:'2.0',result:null})],
  [200,({id})=>JSON.stringify({id,jsonrpc:'2.0',result:'0xaa36a7',error:{}})],
  [200,({id})=>'{"id":'+id+',"jsonrpc":"2.0","result":1,"result":"0xaa36a7"}']
];
const seen=[];
const server=createServer(async(req,res)=>{
  const chunks=[];
  for await(const b of req)chunks.push(b);
  const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const {id,method,params}=body;
  const i=seen.length;
  seen.push([req.method,req.url,req.headers.host,req.headers.cookie,req.headers.authorization,body]);
  if(wrong[i-wants.length]){
    const [status,value,extras]=wrong[i-wants.length];
    res.writeHead(status,{'content-type':'application/json',...extras});
    res.end(typeof value==='function'?value(body):value);
    return;
  }
  const result=method===chain?'0xaa36a7':method===final?latest:blocks.find(b=>b.hash===params[0]);
  res.writeHead(200,{'content-type':'application/json; charset=utf-8'});
  res.end(JSON.stringify({jsonrpc:'2.0',id,result}));
});
server.listen(0,host);
await once(server,'listening');
const port=String(server.address().port),source=connection(port);
try{
  const r=await take(source.ask,'a',Number(low.number),low.hash,Number(latest.number),
    latest.hash,current.tip.slot,()=>now);
  assert.deepEqual(r.blocks,blocks);
  for(const _ of wrong)await assert.rejects(source.ask(chain));
  assert.equal(await source.ask(chain),'0xaa36a7');
  assert.equal(seen.length,wants.length+wrong.length+1);
  for(const [i,observed] of seen.entries()){
    const [method,params]=wants[i]??[chain,[]];
    assert.deepEqual(observed,['POST','/',host+':'+port,undefined,undefined,
      {jsonrpc:'2.0',id:i+1,method,params}]);
  }
  console.log(JSON.stringify({localOnly:true,blocks:r.blocks.length,rejected:wrong.length,archiveReads:0}));
}finally{
  source.close();
  server.closeAllConnections();server.close();
}
