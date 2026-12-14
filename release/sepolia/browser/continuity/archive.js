(() => {
  'use strict';
  const el=id=>document.getElementById(id);
  const status=el('status'),details=el('details'),button=el('verify');
  const dialog=document.querySelector('dialog');
  const initial=details.cloneNode(true);
  function add(parent,tag,value){
    const node=document.createElement(tag);
    node.textContent=value;
    parent.append(node);
    return node;
  }
  const units=n=>String(n/10n**18n)+(n%10n**18n?'.'+String(n%10n**18n).padStart(18,'0').replace(/0+$/,''):'');
  function render(result){
    status.textContent='Verified against the supplied local block';
    status.dataset.state='matched';
    const terms=el('terms');
    for(const s of result.summary)add(terms,'p',s);
    for(const [key,value] of [['Gas payer',result.gasPayer],['Transaction',result.txHash],
      ['Inclusion block',result.blockHash],['Trusted block',result.anchor],['Authorization',result.digest]]){
      add(terms,'h3',key);add(terms,'code',value);
    }
    add(details,'p','Block '+result.block+' · Transaction '+result.index+' · Included');
    for(const r of result.reports){
      const box=add(details,'article','');
      add(box,'h3','@'+r.name+' · '+r.operation+' · '+r.role);
      const table=add(box,'table','');
      const head=table.createTHead().insertRow();
      for(const text of ['Account','Before','After'])add(head,'th',text).scope='col';
      const rows=table.createTBody();
      for(const [key,title] of Object.entries({epoch:'Owner epoch',credit:'Available',stake:'Staked',direct:'Direct earnings',rewards:'Staking rewards'})){
        const row=rows.insertRow();
        add(row,'th',title).scope='row';
        for(const state of [r.before,r.after])add(row,'td',key==='epoch'?String(state[key]):units(state[key]));
      }
      if(r.before.owner!==r.after.owner){
        add(box,'p','Previous owner');add(box,'code',r.before.owner);
      }
      add(box,'p','Owner after this action');add(box,'code',r.after.owner);
    }
    add(details,'p','Amounts in tCAW. Earnings are lifetime totals, already accounted for in the balance.');
    const more=add(details,'button','View signed terms and hashes');
    more.className='plain';
    more.onclick=()=>dialog.showModal();
  }
  let worker,timer,version=0;
  function stop(){
    clearTimeout(timer);
    worker?.terminate();
    worker=undefined;
    button.disabled=false;
  }
  function clear(){
    version++;stop();
    if(dialog.open)dialog.close();
    el('terms').replaceChildren();
    details.replaceChildren(...initial.cloneNode(true).childNodes);
    delete status.dataset.state;
    status.textContent='Awaiting evidence';
  }
  function fail(){
    stop();
    details.replaceChildren();
    status.dataset.state='unresolved';
    status.textContent='Unresolved · Do not resend';
    add(details,'p','Check the original digest and block hash. If they match, obtain a complete proof from another source. Missing evidence cannot establish failure.');
  }
  const form=el('lookup');
  for(const event of ['input','change','reset'])form.addEventListener(event,clear);
  window.addEventListener('pagehide',()=>form.reset());
  form.onsubmit=async event=>{
    event.preventDefault();
    clear();
    const run=version,file=el('file').files[0];
    const digest=el('digest').value.toLowerCase(),anchor=el('anchor').value.toLowerCase();
    details.replaceChildren();
    status.textContent='Checking signatures and state proofs…';
    button.disabled=true;
    try{
      if(!file || file.size>1048576 || !file.size)throw Error();
      const buffer=await file.arrayBuffer();
      if(run!==version)return;
      worker=new Worker('./proof.js');
      timer=setTimeout(()=>{if(run===version)fail();},20000);
      worker.onerror=()=>{if(run===version)fail();};
      worker.onmessage=({data})=>{
        if(run!==version)return;
        if(!data.result){fail();return;}
        stop();
        render(data.result);
        status.scrollIntoView({block:'nearest'});
      };
      worker.postMessage({digest,anchor,buffer},[buffer]);
    }catch{if(run===version)fail();}
  };
})();
