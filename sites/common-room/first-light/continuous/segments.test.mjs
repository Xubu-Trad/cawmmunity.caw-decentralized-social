// No browser or deployed site needed. Test the exact text shared by both runtimes.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {tours,version} from './build.mjs';
const rulesFile=readFileSync(new URL('segments.js',import.meta.url),'utf8');
const {makeSegments}=await import('data:text/javascript;base64,'+Buffer.from(rulesFile+'\nexport {makeSegments}').toString('base64'));
const {layout,validate,points}=makeSegments();
function split(text){
  const info=layout(text);
  assert.ok(info);
  const stops=info.propose();
  assert.ok(stops);
  const parts=stops.slice(1).map((b,i)=>info.read(stops[i],b));
  assert.equal(parts.join(''),text);
  assert.ok(parts.every(s=>points(s)<=420&&s.trim()));
  if(points(text)>420)assert.deepEqual(validate(parts),{body:text,sizes:parts.map(points)});
  return {info,stops,parts};
}
test('420 is a short post. 421 needs review. Twelve full parts fit.',()=>{
  for(const n of [1,419,420,421,839,840,841,5039,5040]){
    const body='🪶'.repeat(n);
    const {parts}=split(body);
    assert.equal(parts.length,Math.ceil(n/420));
    if(n<=420)assert.equal(validate(parts),null);
  }
  assert.equal(layout('あ'.repeat(5041)),null);
  assert.equal(layout('🪶'.repeat(5041)),null);
});
test('line breaks, markup, paragraph breaks, scripts and combining sequences round-trip exactly',()=>{
  const text='\n'+'見'.repeat(392)+'\n\n'+'a '.repeat(110)+'👩🏽‍💻🍣🇯🇵 A\u030A हूँ שלום العربية\n> @fern · #journal/post/12\n**ok**  ';
  const {parts,stops,info}=split(text);
  assert.equal(parts[0],text.slice(0,395));
  for(const stop of info.choices(0,stops[2])){
    const left=info.read(0,stop),right=info.read(stop,stops[2]);
    assert.equal(validate([left,right]).body,text);
  }
  for(const unit of ['a\u030A','🧑🏿‍🏫','🇧🇷','🏳️‍🌈','セ\u3099','कि','👍🏿']){
    const {parts}=split('x'.repeat(419)+unit+'y'.repeat(32));
    assert(parts[1].startsWith(unit));
    const [one,...rest]=[...unit];
    assert.equal(validate(['x'.repeat(419)+one,rest.join('')+'y'.repeat(32)]),null);
  }
});
test('unrepresentable, blank, damaged, too many, oversized or ambiguous parts do not pass',()=>{
  const full='x'.repeat(420);
  for(const invalid of [null,{},'x',[],['hello'],['a','b'],[full,42],[full,null],[full,['text']],[full,' '],
    [full,'\ud800'],[full,'\udc00'],[full,'\r'],[full,'\0'],[full+'y','ok'],Array(13).fill(full)]){
    assert.equal(validate(invalid),null);
  }
  for(const t of ['',' '.repeat(450),'a'+'\u0301'.repeat(420),'b\0','\udfff','x\r\n'])assert.equal(layout(t),null);
  assert.equal(layout('x'+' '.repeat(420)).propose(),null);
});
test('boundaries selected from either side keep all neighbouring parts valid',()=>{
  const text=('短い文です。 Here is an example. 🌙\n'+ 'مرحبا بالعالم '+'Go **outside**. ').repeat(60);
  const {info,stops}=split(text);
  for(let i=1;i<stops.length-1;i++){
    const choices=info.choices(stops[i-1],stops[i+1]);
    assert(choices.includes(stops[i]));
    stops[i]=i%2?choices[0]:choices.at(-1);
    assert.equal(validate(stops.slice(1).map((b,j)=>info.read(stops[j],b))).body,text);
  }
});
test('all site languages carry review, preview, hold, edit and publication copy',()=>{
  assert.equal(Object.keys(tours).length,29);
  for(const row of Object.values(tours))assert(row.every(value=>value.trim())&&row.length===14);
  assert.throws(()=>version('short'));
  assert.match(tours.ja[3],/ささやき/);
  assert.match(tours.ja[2],/返信一覧/);
  assert.match(tours.en[8],/priority 1 and on hold/i);
});
