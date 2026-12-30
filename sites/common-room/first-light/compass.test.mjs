import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {themeCompass} from './compass.mjs';

const lines=['  choices.after(more,library);','  function describe(id){','}',
  '  function reopen(){','    studio.open=dirty;','}',
  '  function pressed(b,id){return String(b.dataset.preset === id)}'];
test('Unexpected baseline or duplicated controls fail the build',()=>{
  for(const line of lines.filter(s=>/after|describe|open=|pressed/.test(s))){
    assert.throws(()=>themeCompass(lines.filter(s=>s!==line).join('\n')));
    assert.throws(()=>themeCompass([...lines,line].join('\n')));
  }
  assert.throws(()=>themeCompass(themeCompass(lines.join('\n'))));
});
test('Native control mirrors both shelves, only commits valid choices and distinguishes saved designs',()=>{
  let bar;
  const chosen=[];
  const element=tag=>({tag,children:[],append(...args){this.children.push(...args)},
    setAttribute(k,v){this[k]=v},replaceChildren(){this.children=[]}});
  const extra=[['northlight','Northlight']];
  const env={extra,presets:new Map([['king','The Old King'],...extra]),document:{createElement:element},
    choices:{before(b){bar=b},after(){}},more:{},library:{},studio:{},dirty:false,
    choose:id=>chosen.push(id),root:{dataset:{theme:'king'}},current:null,bind(){},t:k=>k};
  runInNewContext(themeCompass(lines.join('\n')),env);
  env.reopen();
  const [list,apply]=bar.children;
  assert.deepEqual(list.children.map(g=>g.children[0].textContent),['The Old King','Northlight']);
  assert.equal(list.value,'king');
  assert.equal(apply.disabled,true);
  list.value='northlight';list.onchange();
  assert.equal(apply.disabled,false);
  assert.deepEqual(chosen,[]);
  env.reopen();
  assert.equal(list.value,'king');
  list.value='unknown';apply.onclick();
  assert.deepEqual(chosen,[]);
  list.value='northlight';apply.onclick();
  assert.deepEqual(chosen,['northlight']);
  env.current={name:'<b>King</b>'};
  env.describe('king');
  assert.equal(list.value,'');
  assert.equal(list.children[0].disabled,true);
  assert(list.children[0].textContent.includes(env.current.name));
  assert.equal(env.pressed({dataset:{preset:'king'}},'king'),'false');
  list.value='king';apply.onclick();
  assert.deepEqual(chosen,['northlight','king']);
});
