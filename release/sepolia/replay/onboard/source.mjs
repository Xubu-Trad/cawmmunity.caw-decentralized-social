// A fresh proof process per candidate. Never carry state across archives.
// Only the local application requests reads. The caller awaits all its reads.
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseBoundedJson} from '../../../../public/bounded-json.mjs';

export const cwd=fileURLToPath(new URL('../geth/',import.meta.url));
export const offline=()=>({...process.env,CGO_ENABLED:'0',GOWORK:'off',GOFLAGS:'',GOTOOLCHAIN:'local',GOPROXY:'off'});

export async function withSource(dir,expectedHash,use,supplement=false){
  const args=['run','-mod=readonly','../onboard/witness.go'];
  if(expectedHash==='fixture' && !supplement)args.push('--fixture',resolve(dir));
  else {
    if(!/^0x[0-9a-f]{64}$/.test(expectedHash))throw Error('Missing execution hash');
    args.push(resolve(dir),expectedHash);
    if(supplement)args.push('--supplement');
  }
  const child=spawn('go',args,{cwd,env:offline(),stdio:['pipe','pipe','ignore']});
  const reason=Error('Incomplete offline witness reads');
  let failed=false,total=0,count=0,ended=false,buffer='';
  const queue=[];
  function fail(){
    if(failed)return;
    failed=true;
    child.stdin.destroy();
    child.kill();
    for(const p of queue.splice(0))p.reject(reason);
  }
  const timeout=setTimeout(fail,180000);
  const closed=new Promise(done=>{
    child.on('error',fail);
    child.once('close',code=>{
      clearTimeout(timeout);
      if(code!==0 || !ended || queue.length || buffer.length)fail();
      done();
    });
  });
  child.stdin.on('error',fail);
  child.stdout.on('error',fail);
  child.stdout.setEncoding('utf8');
  child.stdout.on('data',data=>{
    try{
      total+=Buffer.byteLength(data);
      if(total>8388608)throw reason;
      buffer+=data;
      for(let i;(i=buffer.indexOf('\n'))!==-1;){
        const response=parseBoundedJson(buffer.slice(0,i));
        buffer=buffer.slice(i+1);
        if(!queue.length || Object.keys(response).join()!=='result' || response.result==null)throw reason;
        queue.shift().resolve(response.result);
      }
      if(buffer.length>1048576)throw reason;
    }catch{fail();}
  });
  const rpc=async(method,params)=>{
    if(failed || ended || ++count>512 || !['eth_getProof','eth_getCode','eth_call'].includes(method))throw reason;
    const request=JSON.stringify([method,params])+'\n';
    if(Buffer.byteLength(request)>8192)throw reason;
    return new Promise((resolve,reject)=>{
      queue.push({resolve,reject});
      child.stdin.write(request);
    });
  };
  try{
    const result=await use(rpc);
    ended=true;
    child.stdin.end();
    await closed;
    if(failed || count===0)throw reason;
    return result;
  }finally{
    if(!ended)fail();
    await closed;
  }
}
