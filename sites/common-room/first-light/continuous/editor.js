// A local review surface for the existing public composer. No transport,
// storage, identity, payment or account logic. A guest can rehearse the same
// splits. The signed-in writer still owns the only publish button.
;(()=>{
  'use strict';
  const rules=makeSegments();
  const words=/*WORDS*/null, editors=new WeakMap();
  const say=i=>(words[document.documentElement.lang]||words.en)[i];
  const num=n=>window.cawLanguage?.count(n)??String(n);
  function el(name,cls='',text){
    const e=document.createElement(name);
    if(cls)e.className=cls;
    if(text!==undefined)e.textContent=text;
    return e;
  }
  function button(cls,text,fn){
    const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;
  }
  function setup(field,row,send,again){
    const guest=!send;
    const wrap=el('div','caw-parts'),signal=el('p','parts-signal');
    const open=button('parts-open','',review);
    const group=el('section','parts-proof');
    group.tabIndex=-1;
    signal.setAttribute('role','status');
    group.hidden=wrap.hidden=true;
    wrap.append(signal,open,group);
    row.after(wrap);
    const counter=row.querySelector(guest?'.lf-count':'#count');
    const countID=counter.id;
    const heading=field.getAttribute('aria-describedby')||'';
    if(!heading.split(' ').includes(countID))field.setAttribute('aria-describedby',(heading+' '+countID).trim());
    let layout,stops,accepted,view,token,total=0,locked=false,editing=false,lang;
    const segments=()=>stops.slice(1).map((stop,i)=>layout.read(stops[i],stop));
    function reset(){
      layout=stops=accepted=null;
      editing=false;
      group.replaceChildren();
      group.hidden=true;
    }
    function update(value,ticket,wait){
      const code=document.documentElement.lang;
      if(view!==value||token!==ticket){
        view=value;token=ticket;reset();
      }
      total=rules.points(value);locked=!!wait;
      const multi=total>rules.size;
      wrap.hidden=false;
      if(send)send.hidden=multi&&!accepted;
      if(send)send.classList.toggle('parts-final',!!accepted);
      if(!multi){
        open.hidden=true;
        if(signal.textContent!==say(1))signal.textContent=say(1);
        counter.textContent=num(total)+' / '+num(rules.size);
        field.removeAttribute('aria-invalid');
        return true;
      }
      const error=total>rules.capacity?8:!rules.supported()?9:layout===false?10:null;
      counter.textContent=num(total)+' / '+num(rules.capacity);
      field.setAttribute('aria-invalid',String(error!==null));
      open.textContent=say(accepted?6:0);
      open.disabled=locked||!value.trim();
      open.hidden=editing||error!==null;
      group.hidden=!editing;
      const label=error!==null?say(error):accepted?say(guest?12:5):say(1);
      const status=label.replace('{n}',num(accepted?.length||0));
      if(signal.textContent!==status)signal.textContent=status;
      if(editing&&lang!==code)draw();
      for(const c of group.querySelectorAll('button,input'))c.disabled=locked||c.hasAttribute('data-edge');
      return !!accepted&&error===null;
    }
    function focus(target){
      target.focus({preventScroll:true});
      target.scrollIntoView({block:'nearest',behavior:'instant'});
    }
    function refresh(){
      update(view,token,locked);
      if(!guest)again();
    }
    function review(){
      if(locked||view!==field.value)return;
      if(!layout){
        layout=rules.layout(view);
        stops=layout?.propose();
        if(!stops){layout=false;refresh();return}
      }
      accepted=null;editing=true;
      const panel=row.closest('.writing-desk,.lf-draft')?.querySelector('.lf-review[aria-expanded="true"]');
      panel?.click();
      draw();refresh();focus(group);
      group.scrollIntoView({block:'start',behavior:'instant'});
    }
    function draw(){
      lang=document.documentElement.lang;
      group.setAttribute('aria-label',say(0));
      const top=el('div','parts-bar'),cards=[],bars=[];
      const title=el('strong','',say(2).replace('{n}',num(stops.length-1)));
      const edit=button('parts-edit',say(4),()=>{
        editing=false;accepted=null;group.replaceChildren();refresh();focus(field);
      });
      const fresh=button('parts-reset',say(7),()=>{
        stops=layout.propose();draw();refresh();focus(group);
      });
      top.append(title,edit,fresh);
      group.replaceChildren(top);
      const edge=(b,off)=>{b.toggleAttribute('data-edge',off);b.disabled=locked||off};
      function redraw(i){
        const {text,amount}=cards[i];
        text.textContent=layout.read(stops[i],stops[i+1]);
        amount.textContent=num(layout.sum[stops[i+1]]-layout.sum[stops[i]])+' / '+num(rules.size);
      }
      function limit(i){
        const bar=bars[i];if(!bar)return;
        const list=layout.choices(stops[i-1],stops[i+1]),at=list.indexOf(stops[i]);
        bar.list=list;
        bar.slide.max=String(list.length-1);bar.slide.value=String(at);
        bar.slide.setAttribute('aria-valuetext',cards[i-1].amount.textContent);
        edge(bar.earlier,at<=0);edge(bar.later,at>=list.length-1);
        edge(bar.slide,list.length===1);
        bar.row.hidden=list.length===1;
      }
      function move(i,to){
        const bar=bars[i];
        if(locked||!editing||!Number.isInteger(to)||!bar.list[to])return;
        stops[i]=bar.list[to];
        redraw(i-1);redraw(i);
        for(const j of [i-1,i,i+1])limit(j);
      }
      for(let i=0;i<stops.length-1;i++){
        if(i){
          const row=el('div','parts-break'),slide=el('input');
          const label=say(3).replace('{n}',num(i));
          slide.type='range';slide.min='0';slide.step='1';slide.setAttribute('aria-label',label);
          const earlier=button('parts-shift','−',()=>move(i,Number(slide.value)-1));
          const later=button('parts-shift','+',()=>move(i,Number(slide.value)+1));
          earlier.setAttribute('aria-label',label+' −1');
          later.setAttribute('aria-label',label+' +1');
          row.append(el('span','',label),earlier,slide,later);
          slide.oninput=()=>move(i,Number(slide.value));
          bars[i]={row,slide,earlier,later};
          group.append(row);
        }
        const part=el('div','parts-card'),amount=el('bdi'),text=el('p');
        const index=el('bdi','',num(i+1)+' / '+num(stops.length-1));
        index.dir=amount.dir='ltr';
        const head=el('div','parts-line');
        text.dir='auto';text.translate=false;
        head.append(index,amount);part.append(head,text);
        group.append(part);cards.push({text,amount});redraw(i);
      }
      bars.forEach((_,i)=>limit(i));
      const accept=button('parts-approve',say(guest?13:11),()=>{
        if(locked||!editing||view!==field.value)return;
        const parts=segments(),checked=rules.validate(parts);
        if(!checked||checked.body!==view)return;
        accepted=Object.freeze(parts);editing=false;group.replaceChildren();
        refresh();
        focus(send||open);
      });
      group.append(accept);
    }
    return {update,relabel:()=>update(view,token,locked),parts:(value,ticket)=>!locked&&view===value&&field.value===value&&token===ticket?accepted:null};
  }
  function sync(field,row,send,again,value,ticket,busy){
    let state=editors.get(field);
    if(!state){
      state=setup(field,row,send,again);
      editors.set(field,state);
    }
    return state.update(value,ticket,busy);
  }
  document.addEventListener('caw:language',()=>{
    for(const field of document.querySelectorAll('#ink,#lf-draft'))editors.get(field)?.relabel();
  });
  Object.defineProperty(window,'cawThread',{value:Object.freeze({
    sync,capacity:rules.capacity,parts:(field,value,ticket)=>editors.get(field)?.parts(value,ticket)
  })});
})();
