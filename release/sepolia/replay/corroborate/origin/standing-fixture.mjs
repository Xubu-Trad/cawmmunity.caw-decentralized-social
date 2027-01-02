// Historical finality updates and execution headers. The source labels,
// timing of receipts, non-terminal rows and station comparisons are invented
// exclusively for policy tests. No operator or fresh origin is implied.
import {fileURLToPath} from 'node:url';
import {tree} from '../../beacon/header.mjs';
import {simulated,id} from './advance-test-data.mjs';
import {open,stamp} from './collect.mjs';
import {issue,receive} from './outside-ledger.mjs';
import {retain,advance} from './standing-source.mjs';

const mark=x=>'0x'+id(x);
const relay=({root},message)=>({execution_optimistic:false,finalized:true,
  data:{root,canonical:true,header:{message,signature:'0x'+'1'.repeat(192)}}});
const control=n=>({slot:String(n),proposer_index:'1',parent_root:mark('p'+n),
  state_root:mark('s'+n),body_root:mark('b'+n)});
const view=h=>({slot:Number(h.slot),root:tree(h),state:h.state_root});
export function example(){
  const {peer,next,left,right}=simulated();
  const {bootstrap,early,current:frame,transitions}=open(fileURLToPath(
    new URL('holder-check/short-path.json',import.meta.url)),
    'a6b5b98830606aa4eb86fc995d55e61da8c2f8b87ccf4b0edacc104a804dd1ae');
  const prior={bootstrap,early,transitions:[]};
  peer.checkpoint=id(prior);
  const origin=retain(peer,prior,view(bootstrap.data.header.beacon),early.at+60,2);
  const mid=frame.tip.data.finalized_header.beacon,last=next.frame.tip.data.finalized_header.beacon;
  const m=Number(mid.slot),n=Number(last.slot),t=stamp(n);
  const rows=[control(m-192),control(m-128),control(m-64),mid,next.start.data.header.beacon,last];
  const [a,b,c,d,q,r]=rows.map(view);
  const older=[{slot:a.slot,root:a.root,finalized:b.slot,signedRoot:b.root,checkpoint:id(a),
    height:12382000,hash:mark(b)},{slot:c.slot,root:c.root,finalized:d.slot,signedRoot:d.root,
    checkpoint:id(c),height:Number(frame.execution.number),hash:frame.execution.hash}];
  let book=issue('continuing-client',[id('source')],id(origin),id('recognition'),stamp(a.slot)-100,2);
  let first;
  for(const [i,message] of rows.entries()){
    const v=view(message);
    book=receive(book,relay(v,message),id('readback'+i),v,stamp(v.slot)+800);
    if(i===3)first=book;
  }
  const before=advance(origin,null,first,{frame,transitions},frame.at+10);
  const after=advance(origin,before,book,{frame:next.frame,transitions:next.transitions},next.frame.at+10,{left,right});
  const point={slot:q.slot,root:q.root,finalized:n,signedRoot:r.root,expires:t+1798};
  const tip={slot:n,root:r.root,hash:next.frame.execution.hash,stateRoot:next.frame.execution.stateRoot,
    height:Number(next.frame.execution.number),signatureSlot:n+70,participants:410};
  const current={mode:'cold-starts',error:2,tip,point,cut:stamp(m)+1100,reserved:t+815,
    first:t+800,at:t+885,returnedAt:t+860,comparedAt:[t+880,t+885],confirmed:id('compared')};
  const parents=[{began:t+970,at:t+995},{began:t+992,at:t+1015}];
  return {input:{origin,before,after,first,complete:book,older,current,parents},now:t+1120};
}
