// Compare two distinct unregistered fictional people when the hosting identity
// changes while an unfinished profile form stays on the screen. Loopback DB only.
import {exampleDB} from './example-db.mjs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
const [base,major]=process.argv.slice(2);
assert(['15','16'].includes(major));
const root=resolve(base,'cawmmunity.tech');
const {flockAPI}=await import(pathToFileURL(join(root,'flock-api.mjs')));
const {conn,DB}=exampleDB(root,'tech');
async function send(who,view,context,action){
  const headers={'X-CAW-View':view,'X-CAW-Request':randomUUID(),'X-CAW-Page':major,
   'sec-fetch-site':'same-origin','content-type':'application/json','origin':'https://cawmmunity.tech',
   'oai-authenticated-user-id':'local-fictional-'+who};
  if(context)headers['X-CAW-Context']=context;
  const r=await flockAPI(new Request('https://cawmmunity.tech/api/flock'+(action?'':'?presence=1'),{
   headers,method:action?'POST':'GET',body:action?JSON.stringify(action):undefined
  }),DB);
  return {status:r.status,body:await r.json(),context:r.headers.get('X-CAW-Context'),reset:r.headers.get('X-CAW-Reset')};
}
const before=await send('north','enter');
const other=await send('south','enter');
for(const v of [before,other])assert.deepEqual(v.body,{signedIn:true,viewer:0});
const switched=await send('south','0',before.context);
const created=await send('south','0',before.context,{action:'profile',name:'emptyink',about:'fictional',portrait:null});
const writes=conn.prepare('SELECT COUNT(*) AS total FROM hunters').get().total;
const result={version:major,accounts:2,bothUnregistered:true,presenceAfterSwitch:switched.status,formAfterSwitch:created.status,localWrites:writes};
if(major==='15')assert.deepEqual([switched.status,created.status,writes],[200,200,1]);
else{
 assert.deepEqual([switched.status,created.status,writes],[409,409,0]);
 assert.equal(switched.reset,'1');assert.equal(created.reset,'1');
 assert(before.context&&other.context&&before.context!==other.context);
 const ok=await send('north','0',before.context,{action:'profile',name:'emptyink',about:'fictional',portrait:null});
 assert.equal(ok.status,200);result.sameAccount=ok.status;
 assert.equal((await send('north',String(ok.body.viewer),before.context)).status,200);
}
conn.close();console.log(JSON.stringify(result));