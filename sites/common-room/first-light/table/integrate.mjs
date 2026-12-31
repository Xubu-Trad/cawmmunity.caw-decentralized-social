// Deterministic edits to the previously published Journal source.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export const source=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n');
export function once(input,from,to){
  assert.ok(input.includes(from)&&input.indexOf(from)===input.lastIndexOf(from),'single site anchor required '+from.slice(0,72));
  return input.replace(from,()=>to);
}
export const core=()=>once(source('rules.mjs'),'export function lanternRules','function lanternRules');
export function worker(before){
  const api=once(once(source('server.mjs'),"import {lanternRules} from './rules.mjs';\n",''),'export async function lanternDesk','async function lanternDesk');
  const after='    if (!me) return fail(\'Create your profile first.\',409);';
  const mutation="        sql('DELETE FROM flock WHERE follower=? OR author=?',viewer,viewer),";
  // This branch is reachable only inside the existing verified POST envelope.
  // Only seat erasure shares a transaction with any existing Journal action.
  const next=once(once(before,after,after+`
    if (action === 'lantern') {
      if (size>1024 || url.search) return fail('Invalid table request.');
      return await lanternDesk({first,run,viewer,principal,reply,fail},data);
    }`),mutation,mutation+`
        sql('DELETE FROM lantern_tables WHERE north=? OR south=?',viewer,viewer),`);
  return next+'\n'+core()+'\n'+api;
}

export function client(before){
  const ui=once(once(source('client.mjs'),"import {lanternRules} from './rules.mjs';\n",''),'export function mountLantern','function mountLantern');
  const strings=JSON.parse(source('lang.json'));
  const order=Object.keys(strings.en);
  const dictionary={};
  for(const [k,v] of Object.entries(strings)){
    assert.deepEqual(Object.keys(v),order);
    assert.ok(Object.values(v).every(x=>typeof x==='string'&&x.length&&x.length<=790&&!/[<>]/u.test(x)));
    dictionary[k]=Object.values(v);
  }
  const injected=`
  ${core()}
  ${ui}
  const tableCopy=${JSON.stringify(dictionary)},tableKeys=${JSON.stringify(order)};
  const tableT=(lang,k)=>(tableCopy[lang]||tableCopy.en)[tableKeys.indexOf(k)];
  function updateTableNews(){
    const lang=document.documentElement.lang||'en';
    const line=document.querySelector('[data-lantern-news]');
    if(line)line.textContent=tableT(lang,'title')+' · '+tableT(lang,'format')+' · '+tableT(lang,'chat')+' · '+tableT(lang,'note');
  }
  updateTableNews();
  document.addEventListener('caw:language',updateTableNews);
  const cardRoom=mountLantern({
    api,label:say,translate:tableT,escape,seal:document.querySelector('#seal [data-caw-table-launch]'),
    member:(profile=false)=>!paused&&!!accountContext&&lastEnd()===localEnd&&
      (profile?scope==='0':/^[1-9][0-9]*$/.test(scope))
  });
  window.openJournal = openJournal;`;
  const end='  window.openJournal = openJournal;';
  const anchor=' data-msg="'+ '${key}' +'"></a>'+'\x60'+").join('')+'</nav>';";
  const lines=before.split('\n');
  const i=lines.findIndex(v=>v.includes("const tabs = () => '<nav class=\"reader-tabs\""));
  assert(i>0&&lines[i+1].endsWith(anchor));
  lines[i+1]=lines[i+1].replace(".join('')+'</nav>';"," .join('')+cardRoom.link()+'</nav>';");
  return once(lines.join('\n'),end,injected);
}
export function page(previous,tech,old,stamp,date){
  assert.equal(previous.split(old).length,4);
  let html=previous.replaceAll(old,stamp);
  const day='<time class="gate-context" datetime="2026-12-30" dir="ltr" translate="no">2026-12-30</time>';
  const note='<p data-lantern-news>The Lantern Table · Texas Hold’em · Table chat · Play chips only. No money or prizes.</p>';
  html=once(html,day,day.replaceAll('2026-12-30',date)+'\n    '+note);
  if(tech){
    const item='<a data-msg="nav.journal" href="#journal" data-sigil="journal" data-place="journal">Journal</a>';
    html=once(html,item,item+'\n        <a href="#lantern" data-caw-table-launch aria-haspopup="dialog">Hold’em</a>');
  }
  return html;
}
