// Separate, opt-in transport test. No beacon node, outside network or keys.
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {networkInterfaces} from 'node:os';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {client} from './parent-fetch.mjs';

assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolate network and enable loopback');
const header=JSON.parse(readFileSync(new URL('../../beacon/record/first.json',import.meta.url))).checkpoint;
const path='/eth/v1/beacon/headers/finalized',origin='127.0.0.1';
const valid=JSON.stringify(header);
const answers=[
  [200,valid],[302,'{}',{location:'/must-not-follow'}],[404,'{}'],[206,valid],
  [200,valid,{'content-type':'text/html'}],[200,valid,{'content-encoding':'br'}],
  [200,'{"value":0,"value":1}'],[200,' '.repeat(4097)+valid],[200,Buffer.from([0xff])],
  [200,'\ufeff'+valid],[200,'{"x":'],[200,valid]
];
const requests=[];
const server=createServer((req,res)=>{
  const i=requests.length;
  requests.push([req.method,req.url,req.headers.host,req.headers.accept,req.headers['accept-encoding'],
    req.headers.cookie,req.headers.authorization]);
  const [status,body,head]=answers[i]??[400,'{}'];
  res.writeHead(status,{'content-type':'application/json; charset=utf-8',...head});
  res.end(body);
});
server.listen(0,origin);
await once(server,'listening');
const port=String(server.address().port);
const source=client(port);
try{
  assert.deepEqual(await source.get(path),header);
  for(let i=1;i<answers.length-1;i++)await assert.rejects(source.get(path));
  assert.deepEqual(await source.get(path),header);
  assert.equal(requests.length,answers.length);
  for(const request of requests){
    assert.deepEqual(request,['GET',path,origin+':'+port,'application/json','identity',undefined,undefined]);
  }
  console.log(JSON.stringify({localOnly:true,accepted:2,rejected:answers.length-2,archiveReads:0}));
}finally{
  source.close();
  server.closeAllConnections();server.close();
}
