// Local rehearsal layer. This file is not part of either public-site build.
import {rediscover} from './return.mjs';
import {panel} from './panel.mjs';
import {journal} from './flight.mjs';
import {snapshot,lookup} from './rescue.mjs';
const $=id=>document.getElementById(id);
const show=(id,on)=>{$(id).hidden=!on;};

export function dashboard({bind,record,rpc,check,bindAction,render,recovered}){
  const {label,make,section,publish,clear}=panel(bind,true);
  const delivery=make('section',null,'delivery');
  const reference=make('input',null,'reference');
  reference.maxLength=66;reference.spellcheck=false;reference.autocomplete='off';reference.autocapitalize='none';
  const caption=make('label','input');caption.htmlFor='reference';
  const line=make('p','blank','lastState');line.setAttribute('role','status');
  const code=make('output',null,'lastId');code.className='mono';
  const lookupPanel=make('details',null,'rescue');
  lookupPanel.append(make('summary','lookup'),make('p','help'),caption,reference,
    make('button','scan','find'),make('p','without'),make('button','discover','discover'),make('p',null,'searchState'));
  $('reviewPanel').append(make('div',null,'quoteInfo'));
  delivery.append(make('h2','status'),line,code,lookupPanel,make('p','notFinal'));
  $('result').after(delivery);
  const error=$('searchState');error.setAttribute('role','status');
  const view=$('selectedName');
  const unresolved=state=>state && !['included','reverted'].includes(state.state);
  let store,ticket,busy=true,awaiting=true,loaded=false,query=0;
  const read=async(name=view.value)=>{
    const request=++query;
    view.value=name;
    clear('waiting');
    try{
      const state=await snapshot(record,rpc,ticket.account,name);
      await check();
      if(request===query)publish({...state,domain:record.deploymentDomain});
    }catch{if(request===query)clear('unverified');}
  };
  view.oninput=()=>{query++;clear();};
  const gate=()=>{
    if(!loaded){$('readName').disabled=true;$('find').disabled=true;$('discover').disabled=true;}
    for(const key of ['submit','sign','estimate','review']){
      if(busy||awaiting)$(key).disabled=true;
    }
  };
  async function reconcile(){
    let row;
    awaiting=true;
    try{
      row=await store.status();
      awaiting=!!unresolved(row);
      label(line,awaiting?'pending':row?row.state:'blank');
      code.textContent=row?.digest||'';
      if(awaiting){reference.value=row.digest;lookupPanel.open=true;}
    }catch{label(line,'trouble');}
    return row;
  }
  async function refresh(){
    if(!ticket)return;
    busy=true;
    try{await reconcile();}finally{busy=false;gate();}
  }
  async function connect(t){
    ticket=t;
    loaded=true;
    try{
      store=journal({domain:record.deploymentDomain,wallet:record.contracts.FundedWallet.address,
        locks:navigator.locks,storage:window.localStorage,rpc});
      if(!navigator.locks?.request)store=null;
    }catch{store=null;}
    await refresh();
    await read();
  }
  // Changing a name clears all earlier figures immediately. Outside writes
  // cannot unlock a tab until a fresh, explicit read in that tab.
  window.addEventListener('storage',ev=>{
    if(ticket && (!ev.key||ev.key===store?.key)){query++;clear();awaiting=true;gate();label(line,'pending');}
  });
  bindAction('readName',async()=>{await read();await refresh();});
  async function find(byName){
    const name=view.value;
    const digest=reference.value.trim().toLowerCase();
    const row=await reconcile();
    if(!byName && unresolved(row) && digest!==row.digest){label(error,'missing');return;}
    label(error,'waiting');
    try{
      await check();
      const result=byName?await rediscover({record,rpc,name}):await lookup(record,rpc,ticket.account,digest);
      await check();
      if(unresolved(row) && (row.digest!==result.digest||row.kind!==result.kind)){label(error,'missing');return;}
      reference.value=result.digest;
      if(store)await store.acknowledge(result);
      await recovered(result);
      render(result);
      await refresh();
      await read(result.reports[0]?.name||'');
      label(error,result.reverted?'reverted':'included');
      $('result').scrollIntoView({block:'nearest'});
    }catch{label(error,'missing');await refresh();}
  }
  bindAction('find',()=>find(false));
  bindAction('discover',()=>find(true));
  const quote=tx=>{
    const area=$('quoteInfo');
    area.replaceChildren();
    if(!tx)return;
    const value=make('div');value.className='mono';
    value.textContent=BigInt(tx.gas)+' · '+BigInt(tx.gasPrice)+' wei · '+BigInt(tx.nonce);
    area.append(make('b','exact'),value,make('p','limit'));
  };
  const deliver=async(kind,digest,send,preflight)=>{
    await check();
    if(!store)throw Error('No durable journal');
    try{
      return await store.deliver(kind,digest,()=>{
        clear('waiting');
        $('balance').textContent='—';
        code.textContent=digest;
        label(line,'pending');
        return send();
      },preflight);
    }finally{await refresh();}
  };
  async function included(saved,result){
    if(saved.digest && store && (!result.reverted||saved.kind==='direct')){
      await store.acknowledge({kind:saved.kind,digest:saved.digest,tx:saved.hash,reverted:!!result.reverted,hash:result.hash,block:result.block});
    }
    await refresh();
    await read(result.reports[0]?.name||'');
  }
  gate();
  return {connect,deliver,included,gate,quote,refresh};
}
