// Two public CAW sites only. No cookies, credentials, application queries, logins or redirect following.
import {get} from 'node:https';
import assert from 'node:assert/strict';

const paths=['/', '/?theme=vale'];
async function landing(host, path){
  return new Promise((resolve, reject)=>{
    const req=get({hostname:host,path,agent:false,rejectUnauthorized:true,
      headers:{'Cache-Control':'no-cache'},signal:AbortSignal.timeout(25000)},res=>{
        const {statusCode:status,socket,headers}=res;
        const row={host,path,status,tls:socket.authorized,version:socket.getProtocol(),
          location:headers.location??null,hsts:headers['strict-transport-security']??null};
        res.destroy();
        resolve(row);
      });
    req.on('error', reject);
  });
}
const rows=[];
for(const base of ['cawmmunity.codes','cawmmunity.tech']){
  for(const path of paths){
    for(const host of ['www.'+base,base]){
      const row=await landing(host,path);rows.push(row);
    }
  }
}
console.log(JSON.stringify({at:new Date().toISOString(),rows},null,2));
for(const {host,path,status,tls,location} of rows){
  assert.equal(tls,true);
  if (host.startsWith('www.')){
    assert.ok(status===301||status===308,'permanent www redirect');
    assert.equal(location,'https://'+host.slice(4)+path);
  } else {
    assert.equal(status,200);assert.equal(location,null);
  }
}
