// Child of the disposable rehearsal only. Each sponsor opens its own provider
// and private SQLite journal. Configuration arrives once on the parent IPC pipe.
import {createServer} from 'node:http';
import {once} from 'node:events';
import {JsonRpcProvider} from 'ethers';
import {createRelay} from './relay.mjs';
import {openRelayJournal} from './journal.mjs';
import {checkDeployment} from './pins.mjs';
import {relayHandler} from './http.mjs';

if(!process.send || process.argv.length!==2)throw Error('Rehearsal parent required');
let server,provider,journal,stopping=false;
const pending=new Set();
async function close(){
  if(stopping)return;
  stopping=true;
  if(server?.listening){
    server.close();
    server.closeAllConnections();
  }
  await Promise.allSettled([...pending]);
  journal?.close();
  provider?.destroy();
  if(process.connected)process.disconnect();
}
for(const signal of ['SIGINT','SIGTERM','disconnect'])process.once(signal,close);

process.once('message',async({record,endpoint,from,file,origin,port})=>{
  try{
    if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(endpoint) || !Number.isInteger(port))throw Error();
    provider=new JsonRpcProvider(endpoint,undefined,{cacheTimeout:-1,batchStallTime:1});
    const rpc=provider.send.bind(provider);
    journal=openRelayJournal(file,{record,from});
    const relay=createRelay({record,rpc,from,journal,maxGas:15000000n,
      checkDeployment:()=>checkDeployment(record,rpc),
      send:tx=>rpc('eth_sendTransaction',[tx])});
    const serve=relayHandler({relay,origin,host:()=>'127.0.0.1:'+server.address().port});
    server=createServer((req,res)=>{
      if(stopping){res.destroy();return;}
      const job=serve(req,res).catch(()=>res.destroy());
      pending.add(job);
      job.finally(()=>pending.delete(job));
    });
    server.listen(port,'127.0.0.1');
    await once(server,'listening');
    if(!stopping)process.send({port:server.address().port});
  }catch{
    process.exitCode=1;
    await close();
  }
});
