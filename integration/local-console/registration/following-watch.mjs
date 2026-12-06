const input=document.querySelector('#name'), items=document.querySelector('#items'), status=document.querySelector('#status');
let generation=0,timer;
function reset(){
  clearTimeout(timer);generation++;items.replaceChildren();status.textContent='';
}
async function read(path){
  const response=await fetch('/checkpoint/'+path,{cache:'no-store'});
  if(!response.ok)throw Error(await response.text());
  return response.json();
}
function line(parent,tag,text){
  const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
}
function watch(name){
  reset();const active=generation;
  const hash=document.querySelector('#hash').value.trim(),at=document.querySelector('#height').value.trim();
  const query=hash||at?'?'+new URLSearchParams({height:at,hash}):'';
  let head=null,height=null,signed=null,remembered=new Map();
  async function refresh(){
    try{
      if(head){
        const current=await read('head'+query);
        if(current.head===head && current.height===height && current.signed===signed)return;
      }
      if(active!==generation)return;
      items.replaceChildren();status.textContent='Checking follows and payout receipts…';
      const feed=await read('following/'+encodeURIComponent(name)+query);
      if(active!==generation)return;
      const next=new Map(),cards=document.createDocumentFragment();
      for(const {post} of feed.items){
        const card=line(cards,'article',''),old=remembered.get(post.hash);
        line(card,'h2',post.kind==='recaw'?post.name+' reCAWed '+post.originalName:post.name);line(card,'blockquote',post.body);line(card,'p',post.hash);
        if(old && old.blockHash!==post.blockHash)line(card,'p','Re-mined in a different block');
        line(card,'h3','Current payouts');
        if(post.kind==='recaw')line(card,'p','Original author · '+post.authorCredit+' CAW · '+post.author);
        for(const c of post.credits)line(card,'p',c.amount+' CAW · '+c.staker);
        next.set(post.hash,post);
      }
      let missing=0;
      for(const [hash,old] of remembered){
        if(next.has(hash)||!feed.targets.includes(old.name))continue;
        const card=line(cards,'article','');line(card,'h2','Unresolved · '+old.name+(old.kind==='recaw'?' reCAW':''));
        line(card,'p',hash);line(card,'p','No current payout verified.');
        next.set(hash,old);missing++;
      }
      items.replaceChildren(cards);remembered=next;head=feed.head;height=feed.height;signed=feed.signed;
      status.textContent=feed.items.length+' verified · '+missing+' unresolved · '+feed.targets.length+' followed · '+(feed.signed?'signed receiver checkpoint ':query?'supplied checkpoint ':'local tip ')+height+' · '+head;
    }catch(e){
      if(active===generation){head=null;items.replaceChildren();status.textContent=e.message+' Checking again in 5 seconds.';}
    }finally{
      if(active===generation)timer=setTimeout(refresh,5000);
    }
  }
  refresh();
}
document.querySelector('form').oninput=reset;
document.querySelector('form').onsubmit=e=>{e.preventDefault();watch(input.value);};
