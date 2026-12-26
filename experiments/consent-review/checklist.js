const byId=id=>document.getElementById(id);
const details=[
  ['Seller','This username','The registry permits the helper to transfer this name. A standing grant can still cover it after this approval is cleared.'],
  ['Seller','Every name in this registry','The registry covers every name the seller holds in this registry, including names acquired later.'],
  ['Buyer','Payment allowance','The buyer approved the helper for up to 700 trial CAW. This is separate from the balance attached to the name.']
];
const controls=grants.map((key,i)=>{
  const [actor,title,copy]=details[i];
  const row=document.createElement('article');
  const add=(root,tag,t='')=>{
    const node=document.createElement(tag);node.textContent=t;root.append(node);return node;
  };
  const info=add(row,'div');
  const caption=add(info,'span');
  add(info,'h3',title);
  add(info,'p',copy);
  const btn=add(row,'button');
  btn.type='button';
  btn.addEventListener('click',()=>{
    if(status(state,key)!=='active')return;
    state=rehearse(state,key);paint();
  });
  byId('rows').append(row);
  return {key,actor,title,row,caption,btn};
});
let state;
function paint(){
  const now=view(state);
  const n=now.active.length;
  byId('total').textContent=n+' of 3 active';
  byId('context').textContent=state.withOperator?
    'The trial deliberately added a standing permission after cancellation. It was off when the agreement closed.':
    'At cancellation, the standing permission was off. Changing the trial record or the later grant resets the preview.';
  for(const {key,actor,title,row,caption,btn} of controls){
    const s=status(state,key);
    const text=s==='active'?'Preview revoke':s==='off'?'Already off':'Cleared in preview';
    caption.textContent=actor+' · '+(s==='active'?'Active':s==='off'?'Off':'Preview cleared');
    btn.textContent=text;
    btn.setAttribute('aria-disabled',String(s!=='active'));
    btn.setAttribute('aria-label',text+' · '+actor+' · '+title);
    row.dataset.state=s;
  }
  byId('summary').textContent='Agreement closed. '+(now.helperMayMoveName?
    'The helper still has transfer permission. ':'Neither transfer grant remains in this preview. ')+
    'Payment allowance in preview is '+now.paymentLimit+' trial CAW.';
}
function reset(){
  state=start(cases[Number(byId('sample').value)],byId('extra').checked);paint();
}
byId('sample').addEventListener('change',reset);
byId('extra').addEventListener('change',reset);
byId('reset').addEventListener('click',reset);
reset();
