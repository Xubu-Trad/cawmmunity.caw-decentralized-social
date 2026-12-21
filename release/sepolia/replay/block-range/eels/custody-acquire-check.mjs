// Fixed, already mined local trials only. The test operator prepares both
// sources and the reference. This can never demonstrate separate custody.
import assert from 'node:assert/strict';
import {createConnection} from 'node:net';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {networkInterfaces} from 'node:os';
import {readFileSync,existsSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {main as reference} from '../logbook/custody-reference.mjs';
import {capture} from '../logbook/custody-collect.mjs';
import {exercise} from './custody-check.mjs';
const [home,key,revision]=process.argv.slice(2);
const closed=async port=>{
  const s=createConnection({port,host:'127.0.0.1'});
  const [e]=await once(s,'error');
  assert.equal(e.code,'ECONNREFUSED');
};
function needIsolation(){
  assert.deepEqual(Object.keys(networkInterfaces()),['lo']);
  const links=readFileSync('/proc/self/net/dev','utf8').trim().split('\n').slice(2);
  assert.equal(links.length,1);
  assert.match(links[0],/^\s*lo:/);
}
const load=p=>JSON.parse(readFileSync(p));
const source=(root,k)=>readFileSync(join(root,k+'.ndjson'),'utf8').trim().split('\n').map(s=>{
  const x=JSON.parse(s);return x.result??x;
});
const nonce=()=>randomBytes(32).toString('hex');
async function run(root,side){
  const input=join(root,side),base=join(root,'notes');
  const {round,reference:fp}=load(join(base,'pins.json'));
  const roles=join(base,'roles.json');
  const blocks=source(input,'blocks');
  const paths=source(input,'proofs');
  const batches=side==='receipts'?source(input,'receipts'):[];
  let refuse=true,denied=0,full=0,receiptReads=0,errors=0;
  const http=createServer(async(req,res)=>{
    try{
      assert.equal(req.method,'POST');
      assert.equal(req.headers.host,'127.0.0.1:'+http.address().port);
      assert(!req.headers.authorization&&!req.headers.cookie&&!req.headers.origin&&req.url==='/');
      let body='';for await(const part of req){body+=part;assert(body.length<512)}
      const {jsonrpc,id,method,params:q}=JSON.parse(body);
      assert.equal(jsonrpc,'2.0');assert.equal(id,1);
      let result;
      if(method==='eth_chainId'){
        assert.deepEqual(q,[]);
        result='0xaa36a7';
      }else if(method==='eth_getBlockByNumber'){
        assert.equal(q.length,2);
        const b=blocks.find(x=>x.number===q[0]);assert(b);
        if(q[1]){
          assert(side==='body'&&q[1]===true);
          full++;
          result=b;
        }else{
          assert(q[1]===false);
          result=side==='body'?{...b,transactions:b.transactions.map(t=>t.hash)}:b;
        }
      }else if(method==='eth_getBlockReceipts'){
        assert.equal(side,'receipts');assert.equal(q.length,1);
        receiptReads++;
        result=batches.find(x=>x[0]?.blockNumber===q[0]);assert(result);
      }else{
        assert.equal(method,'eth_getProof');
        assert(paths.some(x=>x.address===q[0]));
        assert.deepEqual(q,[q[0],[],'0xaa']);
        result=paths.find(x=>x.address===q[0]);
      }
      if(refuse&&q[0]==='0x14'&&(q[1]===true||method==='eth_getBlockReceipts')){
        denied++;
        res.writeHead(503);res.end();return;
      }
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end(JSON.stringify({jsonrpc,id,result}));
    }catch{errors++;res.writeHead(400);res.end()}
  });
  http.listen(0,'127.0.0.1');await once(http,'listening');
  const port=String(http.address().port);
  const target=join(root,'held-'+side);
  const step=(phase,pin=fp)=>capture([phase,side,round,pin,roles,target,port]);
  const absent=()=>assert(!existsSync(join(target,'.collected')));
  try{
    const x=await reference(['reference','trial',round,roles,'-','--local',port]);
    assert.equal(x.fingerprint,fp);
    await assert.rejects(step('start',nonce()));
    assert(!existsSync(target)&&!full&&!receiptReads);
    await assert.rejects(step('start'));
    absent();
    assert(denied>0);
    await assert.rejects(step('resume',nonce()));
    absent();
    refuse=false;
    const result=await step('resume');
    assert(result.scope==='COLLECTION_ONLY'&&!result.recovered&&!result.selectedNameSent);
    assert(existsSync(join(target,'.collected')));
    if(side==='body')assert(result.newFullBlockAndProofReads===24&&full===171&&!receiptReads);
    else assert(receiptReads>0&&!full);
    await assert.rejects(step('resume'));
    assert.equal(errors,0);
  }catch(err){http.close();http.closeAllConnections();throw err}
  const probe=async()=>{
    const r=await fetch('http://127.0.0.1:'+port,{method:'POST',signal:AbortSignal.timeout(4000),
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]})});
    assert.equal((await r.json()).result,'0xaa36a7');
  };
  const stop=async()=>{
    const done=once(http,'close');http.close();http.closeAllConnections();await done;
    await closed(port);
    assert.equal(errors,0);
  };
  return {stop,probe,stats:{side,wrongReferenceRefused:true,interruptionHeight:20,resumed:true,
    storageQueries:0,selectedNameSent:false}};
}
async function main(){
  needIsolation();
  assert(['first','second'].includes(key));
  const root=join(home,key);
  {
    renameSync(join(root,'events'),join(root,'receipts'));
    const sources=[];
    const stop=async()=>Promise.all(sources.splice(0).map(h=>h.stop()));
    try{
      sources.push(await run(root,'receipts'));
      sources.push(await run(root,'body'));
      const stats=sources.map(h=>h.stats);
      const recovered=await exercise(root,()=>Promise.all(sources.map(h=>h.probe())),stop,revision);
      console.log(JSON.stringify({history:key,sources:stats,recovered}));
    }finally{await stop()}
  }
}
main().catch(()=>{
  console.error('INCOMPLETE. Check the isolated local sources and interruption.');
  process.exitCode=2;
});
