import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {start} from './entrance.mjs';

export const source=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const once=(input,old,replacement)=>{
  assert.equal(input.split(old).length,2,old);
  return input.replace(old,()=>replacement);
};
export function page(original,isJournal,before,after,date){
  const landmark=isJournal?'<details class="access-detail">':'<div class="fl-settings">';
  const news='<p data-lantern-news>';
  assert.equal(original.split(before).length,4);
  assert(!original.includes('id="question-05"')&&!original.includes('data-q5='));
  let html=start(isJournal,once,original.replaceAll(before,after));
  const previousDate='<time class="gate-context" datetime="2026-12-31" dir="ltr" translate="no">2026-12-31</time>';
  html=once(html,previousDate,previousDate.replaceAll('2026-12-31',date));
  html=once(html,landmark,source('question.html').trim()+'\n  '+landmark);
  const note='<p data-q5-news><a href="#question-05"><span data-q5="mode">Open question</span> <bdi dir="ltr">05</bdi> · <span data-q5="title">Who earns a like?</span></a> · <span data-q5="draft">Draft a reply</span></p>';
  const link=isJournal?'<a data-msg="home.welcome" href="#welcome">Where to begin</a>':'<a data-msg="guide.plan" href="#quickstart">How to take part</a>';
  return once(html,news,'<p data-fl-news>'+link+'</p>\n    '+note+'\n    '+news);
}
export function client(before){
  const labels=JSON.parse(source('words.json'));
  const prior=JSON.parse(source('../table/lang.json'));
  assert.deepEqual(Object.keys(labels).sort(),Object.keys(prior).sort());
  const shape=Object.keys(labels.en);
  assert.equal(shape.length,21);
  for(const [locale,l] of Object.entries(labels)){
    assert.deepEqual(Object.keys(l),shape,locale);
    for(const s of Object.values(l))assert(typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<350&&!/[<>\\\x00-\x1f]/u.test(s),locale);
  }
  assert(!before.includes('function questionFive('));
  return before+'\n;'+once(source('question.js'),'__CAW_QUESTION_WORDS__',JSON.stringify(labels));
}
