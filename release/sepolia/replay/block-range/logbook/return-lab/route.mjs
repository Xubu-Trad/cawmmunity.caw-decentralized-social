// Local exercise only. One machine, no external source, profiles or witness.
// Never accept a caller's endpoint or filename. The client uses a private
// test listener only inside the Linux network namespace created by the user.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createServer,request} from 'node:http';
import {existsSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {networkInterfaces} from 'node:os';
import {fileURLToPath} from 'node:url';

const here=fileURLToPath(new URL('../',import.meta.url));
const calls=new Set(['source-socket','range-capture','range-reader','transfer-station']);
const methods=new Set(['eth_chainId','eth_getBlockByNumber','eth_getBlockReceipts','eth_getProof']);
export function environment(){
  assert.equal(process.platform,'linux');
  assert.ok(process.getuid()>0&&process.getuid()===process.geteuid());
  const peers=Object.entries(networkInterfaces());
  assert.ok(peers.length===1&&peers[0][0]==='lo'&&peers[0][1].every(n=>n.internal),'loopback only');
  for(const key of ['NODE_OPTIONS','NODE_USE_ENV_PROXY','HTTP_PROXY','http_proxy','HTTPS_PROXY','https_proxy','ALL_PROXY','all_proxy']){
    assert.ok(!process.env[key],'use a clean environment');
  }
}

function start(script,params,input=''){
  environment();
  assert.ok(calls.has(script));
  const child=spawn(process.execPath,[script+'.mjs',...params],{cwd:here,stdio:'pipe',timeout:120000});
  let out='',err='';
  child.stdout.on('data',b=>{out+=b});
  child.stderr.on('data',b=>{err+=b});
  child.stdin.on('error',()=>{});
  child.stdin.end(input);
  const closed=once(child,'close');
  return {child,closed,output:()=>out,errors:()=>err};
}
export async function run(script,params,{input='',refuse=false}={}){
  const job=start(script,params,input);
  const [code,signal]=await job.closed;
  const label=script+' '+params[0];
  assert.equal(signal,null,label+' timed out');
  assert.equal(code,refuse?2:0,label+' exit');
  assert.ok(job.output().length<4096&&job.errors().length<320,label+' report length');
  if(refuse){
    assert.equal(job.output(),'');
    assert.ok(job.errors().startsWith('INCOMPLETE.'),label+' refusal');
    assert.doesNotMatch(job.errors(),/mist|fern|0x|\/tmp\/|\/dev\/|[a-f0-9]{40}/i);
    return;
  }
  assert.equal(job.errors(),'',label);
  const record=JSON.parse(job.output());
  assert.equal(record.independentCustody,false);
  return record;
}

async function startView(config,folder){
  const pipe=join(folder,'reads.sock');
  const job=start('source-socket',['saved-serve',...config,folder]);
  const end=async()=>{
    if(job.child.exitCode===null&&job.child.signalCode===null)job.child.kill('SIGTERM');
    const [code,signal]=await job.closed;
    assert.equal(signal,null);
    assert.equal(code,0);
    assert.equal(job.errors(),'');
    assert.ok(!existsSync(pipe),'socket left open');
  };
  try{
    for(let k=0;k<3000;k++){
      assert.equal(job.child.exitCode,null,'source exited before serving');
      if(job.output().endsWith('\n'))break;
      await delay(10);
    }
    const r=JSON.parse(job.output());
    const st=lstatSync(pipe);
    assert.ok(st.isSocket()&&st.uid===process.getuid()&&!(st.mode&0o077));
    assert.equal(r.localSocket,true);
    assert.equal(r.liveForwarding,false);
    assert.equal(r.liveNodeRequired,false);
    assert.equal(r.source,'RETAINED_RESPONSES');
    assert.equal(r.eligibleForWitness,false);
    assert.equal(r.maxSeconds,900);
    return {end,pipe,allowed:r.requests};
  }catch(e){await end();throw e}
}

// The controlled process can speak only the four existing methods to
// the fixture's freshly opened local Unix socket. No general forwarding.
export async function session(config,folder,cut,visit){
  environment();
  const source=await startView(config,folder);
  const counts={eth_chainId:0,eth_getBlockByNumber:0,eth_getBlockReceipts:0,eth_getProof:0};
  const requests=new Set();
  let calls=0,error=null,interrupted=false;
  const srv=createServer({maxHeaderSize:4096,requestTimeout:12000},async(req,res)=>{
    try{
      assert.equal(req.socket.remoteAddress,'127.0.0.1');
      assert.equal(req.method,'POST');
      assert.equal(req.url,'/');
      assert.equal(req.headers.host,'127.0.0.1:'+srv.address().port);
      assert.equal(req.headers['content-type'],'application/json');
      const size=Number(req.headers['content-length']);
      assert.ok(size>0&&size<=4096&&++calls<=source.allowed*3+32);
      let body='';
      for await(const part of req){body+=part;assert.ok(body.length<=size)}
      assert.equal(Buffer.byteLength(body),size);
      const {method,params}=JSON.parse(body);
      assert.ok(methods.has(method)&&Array.isArray(params));
      assert.doesNotMatch(body,/mist|fern|6d697374|6665726e|selector|profile|username/i);
      counts[method]++;
      if(interrupted||cut?.({method,params,calls})){
        interrupted=true;
        res.writeHead(503,{'connection':'close'}).end();
        return;
      }
      await new Promise((resolve,reject)=>{
        const req2=request({socketPath:source.pipe,path:'/',method:'POST',agent:false,
          headers:{host:req.headers.host,'content-length':size,'content-type':'application/json'}},reply=>{
          if(reply.statusCode!==200||reply.headers['cache-control']!=='no-store'){
            reply.resume();reject(Error('source did not return the selected local response'));return;
          }
          requests.add(JSON.stringify([method,params]));
          res.writeHead(200,{'content-type':'application/json','connection':'close',
            'content-length':reply.headers['content-length']});
          reply.on('error',reject).on('end',resolve).pipe(res);
        });
        req2.on('error',reject);req2.end(body);
      });
    }catch(e){error=e;res.destroy()}
  });
  try{
    srv.listen({host:'127.0.0.1',port:0,exclusive:true});
    await once(srv,'listening');
    await visit(String(srv.address().port));
    assert.ifError(error);
    assert.equal(interrupted,!!cut,'planned interruption');
    return {requests,counts,calls,allowed:source.allowed};
  }finally{
    srv.closeAllConnections();
    if(srv.listening)await new Promise(resolve=>srv.close(resolve));
    await source.end();
  }
}
