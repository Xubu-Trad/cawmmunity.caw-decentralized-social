// Compare delivered homepage bytes without executing any code or saving network identifiers.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const hash=s=>createHash('sha256').update(s).digest('hex');
const {assets,revision,release}=JSON.parse(readFileSync(new URL('front-pages.json',import.meta.url)));
for(const site of ['codes','tech']){
  const res=await fetch('https://cawmmunity.'+site+'/',{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(25000),headers:{'Cache-Control':'no-cache'}});
  assert.equal(res.status,200);assert(res.headers.get('content-type').startsWith('text/html'));
  let html='';for await(const part of res.body){html+=Buffer.from(part).toString('latin1');assert(html.length<700000)}
  html=Buffer.from(html,'latin1').toString('utf8');
  assert.equal(html.match(/<meta name="caw-version" content="([^"]+)"/)?.[1],release);
  const inline=[...html.matchAll(/<script\b(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/ig)];
  assert(inline.length<2,'unexpected inline scripts');
  const expected=assets[site]['index.html'];
  const direct=hash(html)===expected;
  let matchingMarkers=false,sameRemainder=direct;
  if(!direct&&inline.length===1){
    const [tag,content]=inline[0];
    matchingMarkers=['__CF$cv$params','/cdn-cgi/challenge-platform/','/scripts/jsd/main.js'].every(x=>content.includes(x));
    sameRemainder=hash(html.replace(tag,''))===expected;
  }
  const record={site,revision,at:new Date().toISOString(),sameWholeHTML:direct,inlineCount:inline.length,matchingMarkers,sameRemainder,hsts:res.headers.get('strict-transport-security')};
  console.log(JSON.stringify(record));
  if(!direct&&(!matchingMarkers||!sameRemainder))process.exitCode=1;
}
