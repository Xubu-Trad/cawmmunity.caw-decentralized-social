import {mountBoards,paintTopic,topics} from './boards.mjs';

// A topic can navigate, never sign, submit, or supply a recipient or amount.
const tools={crossing:'/quantum-transfer',archive:'/checkpoint?from=wallet',watch:'/checkpoint/following?from=wallet'};
const destinations={
  feed:['feed'],following:['following'],threads:['threads'],profile:['profile'],compose:['compose'],
  conversation:['thread','Open a conversation or reply to the latest post.'],
  workshop:['wallet'],review:['runtime','Check the amount and recipient before signing.','runtime'],
  messages:['messages'],
  'before-transfer':['messages','Check for locked messages before sending your name.'],
  'former-owner':['messages','Only your current names appear here. A transferred inbox is locked to its former owner.'],
  'pending-recovery':['messages','Unlock the delivery in your receiving browser. On a new device use your recovery code.','dm-portable'],
  'shared-history':['messages','Start a chat with the other owner, then choose Share history for this conversation.'],
  inherited:['messages','Restore a snapshot with the current wallet and your recovery code.','dm-portable'],
  saved:['messages','Unlock the messages held by this name.'],
  'handoff-review':['wallet','Review the recipient, credit and history before sending.','succession'],
  'handoff-receipt':['wallet','Reconnect the sending wallet. Retry appears when a delivery is pending on this device.','succession'],
  'handoff-history':['messages','Unlock the inbox with the wallet that received the name.'],
  confirmed:['messages','After unlocking an inherited snapshot, verify and sign its receipt on the receiving device.'],
  attested:['wallet','Connect the sending wallet on the original device to check the last delivery.','succession'],
  'archive-recovery':['messages','Open your browser-bound file here, or restore on a new device with a recovery code.'],
  'third-owner':['messages','Unlock the latest handoff with the current wallet. Make a fresh backup after each transfer.'],
  flock:['feed','Tap the banner to replay the flight.'],flight:['feed'],
  palette:['feed'],custom:['feed']
};
export function boardTarget(hash){
  const [path,value='']=hash.slice(1).split('/');
  if(hash==='#/boards')return {key:'boards',value:''};
  const id=hash.match(/^#\/board\/([a-z-]+)$/)?.[1];
  if(Object.hasOwn(tools,id)){
    location.replace(tools[id]);
    return {key:'boards',value:''};
  }
  if(Object.hasOwn(destinations,id))return {id,key:destinations[id][0],value:''};
  return {key:path,value};
}

export function mountDirectory(root){
  const by=id=>document.getElementById(id);
  const main=by('boards'),columns=root.querySelector('.columns');
  const bar=document.createElement('div');
  bar.className='board-context';
  bar.innerHTML='<a href="#/boards">‹ All boards</a><strong></strong><span></span>';
  let active,cleanup,frame;
  function go(id){
    if(Object.hasOwn(tools,id))location.assign(tools[id]);
    else if(Object.hasOwn(destinations,id))location.hash='/board/'+id;
  }
  function show(id,page){
    cancelAnimationFrame(frame);
    cleanup?.();
    cleanup=null;
    active=id;
    bar.remove();
    main.hidden=page!=='boards';
    columns.hidden=page==='boards';
    const jump=root.querySelector('.boards-jump');
    jump.href=page==='boards'?'#feed':'#/boards';
    jump.lastChild.nodeValue=page==='boards'?'Journal':'Boards';
    jump.setAttribute('aria-label',page==='boards'?'Back to Journal':'Hunter’s Boards');
    if(page==='boards'){
      cleanup=mountBoards(main,go);
      for(const link of main.querySelectorAll('a[data-topic]')){
        if(Object.hasOwn(tools,link.dataset.topic))link.href=tools[link.dataset.topic];
      }
      return;
    }
    if(!id)return;
    const topic=topics.find(t=>t.id===id);
    const [,help,target]=destinations[id];
    const wallet=page==='wallet';
    bar.dataset.liveTopic=id;
    bar.querySelector('strong').textContent='/'+topic.code+'/  '+topic.title;
    bar.querySelector('span').textContent=help||'';
    const host=document.createElement('div');
    const parent=wallet?by('wallet-page').querySelector('.hero'):root.querySelector('.sky');
    if(wallet)parent.prepend(host);
    else parent.querySelector('img.panorama').after(host);
    cleanup=paintTopic(host,id);
    if(wallet)(by(target)||parent).before(bar);
    else by('central').prepend(bar);
    window.scrollTo(0,0);
    frame=requestAnimationFrame(()=>{
      if(target==='dm-portable' && by(target))by(target).open=true;
      if(wallet && target)bar.scrollIntoView({block:'start'});
      if(id==='palette'||id==='custom'){
        by('appearance').click();
        if(id==='custom')by('tint-code').select();
      }
      if(id==='flight'&&!root.querySelector('.sky[data-flying]'))by('fly').click();
    });
  }
  return {show,topic:()=>active};
}
