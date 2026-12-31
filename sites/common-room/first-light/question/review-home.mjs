// Optional. Node 24 only. Four credential-free reads per public domain.
// No browser, sign-in, Journal API, data submission or execution of downloaded code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const {release,revision,assets}=JSON.parse(readFileSync(new URL('front-pages.json',import.meta.url),'utf8'));
assert.match(revision,/^[0-9a-f]{40}$/);
assert(release.includes(revision.slice(0,10)));
const hash=b=>createHash('sha256').update(b).digest('hex');
const part=text=>{
  const start=text.indexOf('<main id="main"'),end=text.indexOf('</main>');
  assert(start>0&&end>start);
  return text.slice(start,end+7);
};
async function bytes(response){
  const parts=[];let total=0;
  for await(const b of response.body){
    total+=b.length;assert(total<700000,'unexpected size');
    parts.push(b);
  }
  return Buffer.concat(parts);
}
async function check(site,other){
  const root='https://cawmmunity.'+site+'/';
  const get=path=>fetch(root+path,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(30000),
    headers:{'Cache-Control':'no-cache'}});
  const result={site,revision,checkedUTC:new Date().toISOString()};
  for(const name of ['index.html','reading.css','i-social.js']){
    const response=await get(name==='index.html'?'':name);
    assert.equal(response.status,200,'unexpected response at '+site+' /'+name);
    const mt=response.headers.get('content-type')?.split(';')[0];
    const data=await bytes(response);
    const match=hash(data)===assets[site][name];
    if(name==='index.html'){
      assert.equal(mt,'text/html');
      const home=data.toString();
      const actual=home.match(/<meta name="caw-version" content="([^"]+)"/)?.[1];
      if(actual!==release)throw Error('Different website reading. Compare against the source for that reading.');
      assert.equal(hash(part(home)),assets[site].main,'different main content at '+site);
      const ordered=site==='tech'?['id="welcome"','id="project"','id="question-05"']:
        ['id="quickstart"','id="architecture"','id="evidence"','id="sources"','id="question-05"'];
      let at=-1;
      for(const marker of ordered.concat(['data-q5="context"','data-q5="ask"','<table aria-describedby="leaf-note"','class="fl-sources"','class="fl-write"'])){
        const next=home.indexOf(marker,at+1);
        assert(next>at,'missing section or different order at '+site);
        at=next;
      }
      result.sameWholeHTML=match;
      result.sameMain=true;
      result.order=true;
    }else{
      assert(name.endsWith('.js')?['application/javascript','text/javascript'].includes(mt):mt==='text/css');
      assert(match,'different '+name+' on '+site);result[name]=true;
    }
  }
  const redirect=await get(other+'.html');
  await redirect.body?.cancel();
  assert.equal(redirect.status,308);
  assert.equal(redirect.headers.get('location'),'https://cawmmunity.'+other+'/');
  result.peerRedirect=true;
  return result;
}
assert.equal(process.argv.length,2,'run without arguments');
for(const [site,other] of [['codes','tech'],['tech','codes']]){
  const result=await check(site,other);
  console.log(JSON.stringify(result));
  // Do not silently certify any provider-injected or otherwise different page.
  if(!result.sameWholeHTML){
    console.warn(site+' has different page bytes outside main. Check the delivery layer separately.');
    process.exitCode=2;
  }
}
