import {amount} from './amount.mjs';
const $=id=>document.getElementById(id);
const mono=(node,text)=>{
  delete node.dataset.msg;delete node.dataset.values;
  node.textContent=text;
};
function appearance(){
  const root=document.documentElement;
  const accents={dream:'#39ff77',hunter:'#c1e7ff',eileen:'#ffd335',xubu:'#39ff77',cipher:'#35e5ff',
    gilgamesh:'#ff724a',enkidu:'#a789ff',shiba:'#ff68bc',punk:'#ff49e2',vale:'#ccd8e6'};
  try{
    const plain=localStorage.getItem('caw.reading');
    if(plain==='light'||plain==='dark'){root.dataset.reading=plain;return;}
    const active=JSON.parse(localStorage.getItem('caw.illustrations.v1'))?.active;
    if(!Object.hasOwn(accents,active))return;
    const saved=JSON.parse(localStorage.getItem('caw.studio.v1'));
    const tint=Array.isArray(saved?.designs)
      ?saved.designs.slice(0,8).find(d=>d?.name===saved.current && d.art===active)?.tint:null;
    root.style.setProperty('--ink',typeof tint==='string' && /^#[0-9a-f]{6}$/i.test(tint)?tint:accents[active]);
  }catch{} // Preferences are optional and never part of a transaction.
}
export function panel(bind,local){
  appearance();
  const label=(node,name,args)=>bind(node,'balance.'+name,args);
  const make=(tag,key,id)=>{
    const node=document.createElement(tag);
    if(id)node.id=id;
    if(key)label(node,key);
    return node;
  };
  const data=(name,value)=>{
    const row=$('entry-'+name);
    mono(row,String(value));
    if(row.closest('.tiles'))row.classList.toggle('wide',String(value).length>17);
  };
  const field=(name,key,args)=>label($('entry-'+name),key,args);
  const list=(...names)=>{
    const group=make('dl');
    for(const item of names){
      const cell=make('div');
      cell.append(make('dt',item),make('dd','unknown','entry-'+item));
      group.append(cell);
    }
    return group;
  };
  label(document.querySelector('h1'),'title');
  label($('disconnect'),'disconnect');
  if($('backToSite'))label($('backToSite'),'back');
  if(local){
    label($('scope'),'localHint');
    label(document.querySelector('#op option[value=claim]'),'claim');
  }else{
    label($('accountHint'),'guide');
    $('proofPanel').append(make('p','fromHash'));
  }
  const section=make('section',null,'ledger');
  const heading=make('div');
  heading.className='ledge';
  const lead=make('div');
  const chapter=make('div','chapter');chapter.className='overline';
  lead.append(chapter,make('h2','balance'));
  const badge=make('span',local?'localOnly':'read','mode');
  heading.append(lead,badge);
  const group=list('eth','personal','available','stake');
  group.className='tiles';
  const summary=make('p',local?'retained':'noAccount');
  const status=make('p','inactive','readStatus');status.setAttribute('role','status');
  const extra=make('details',null,'record');
  extra.append(make('summary','details'),list('chain','source','name','owner','epoch','address','custody','nonce',
    'unsettled','direct','pool','domain','height','when','stamp','blockHash'),make('p','explain'));
  const gas=make('details',null,'obtaining');
  gas.append(make('summary','gasHelp'),make('p','gasTip'),make('p','token'));
  section.append(heading,summary,group,status,extra,gas);
  if(local){
    const search=make('div');search.className='look';
    const who=make('label','name');who.htmlFor='selectedName';
    const input=make('input',null,'selectedName');
    input.maxLength=64;input.spellcheck=false;input.autocomplete='off';input.autocapitalize='none';
    search.append(who,input,make('button','check','readName'));
    group.before(search);
    $('action').before(section);
  }else document.querySelector('.grid').after(section);
  field('chain',local?'local':'public');
  let timer,step=0;
  const clear=(reason='inactive')=>{
    clearInterval(timer);step++;
    for(const n of section.querySelectorAll('dd:not(#entry-chain)')){n.classList.remove('wide');label(n,'unknown');}
    label(status,reason);
  };
  const publish=({tip,eth,funds,domain,wallet,custody,person,nonce,name,sealed})=>{
    clear('waiting');
    const current=step;
    const stamp=tip.executionTime;
    const tick=()=>{
      if(current!==step)return;
      const age=Math.floor(Date.now()/1000)-stamp;
      if(age<0 || age>(local?3600:7200) || (sealed&&Math.floor(Date.now()/1000)>sealed.expires)){
        clear('stale');if(!local)label($('proof'),'stale');return;
      }
      field('when','minutes',{seconds:age});
    };
    data('eth',amount(eth)+' ETH');
    field('source',local?'verified':sealed?'signed':'header');
    data('height',tip.executionBlock);
    data('stamp',new Date(stamp*1000).toISOString().slice(0,19).replace('T',' ')+' UTC');
    data('blockHash',tip.executionHash);
    if(local){
      data('domain',domain);data('address',wallet);data('nonce',nonce);
      data('personal',amount(person)+' tCAW');data('custody',amount(custody)+' tCAW');
      if(funds){
        data('name','@'+name);data('owner',funds.owner);data('epoch',funds.epoch);
        for(const [key,v] of Object.entries({available:funds.credit,stake:funds.stake,unsettled:funds.pending,
          direct:funds.direct,pool:funds.rewards}))data(key,amount(v)+' tCAW');
      }
    }else field('domain','blocked');
    label(status,local?(funds&&!funds.owned?'moved':'verified'):sealed?'signed':'header');
    timer=setInterval(tick,15000);tick();
  };
  return {label,make,clear,publish,section};
}
