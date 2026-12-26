// Executable policy questions only. No credentials, signatures, contracts,
// user-supplied messages, or network. The only application module under comparison
// is the repository's synthetic accounting demo.
import {createHash} from 'node:crypto';
import {applyAction,createState,previewAction,canonicalExport,rebuild} from '../../public/model.mjs';

const need=(ok,code)=>{if(!ok)throw Error(code)};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=x=>createHash('sha256').update(x).digest('hex');
const seed={version:1,scenario:'appendix-demo-v1',accounts:['mist','fern','reed'].map((name,i)=>
  ({name,controller:'device-'+name,balance:'100000000000000000000000',stake:String(i+1)})),posts:[]};
const write=[
  {actor:'mist',kind:'caw',text:'at the crossing'},
  {actor:'fern',kind:'like',postId:'post-event1'},
  {actor:'mist',kind:'transfer',newController:'device-jade'},
  {actor:'fern',kind:'recaw',postId:'post-event1'},
  {actor:'mist',kind:'transfer',newController:'device-mist'},
  {actor:'fern',kind:'transfer',newController:'device-birch'}
];
const controls=['registry','wallet','application','destination','chain','finality','fundsSettled'];
const now=45;
const needFields=(o,n)=>need(o&&typeof o==='object'&&
  equal(Object.keys(o).sort(),n.slice().sort()),'FIELDS');
const title=o=>[o.name,o.controller,o.epoch];
const owner=(state,who)=>title(state.accounts[who]);
const balance=s=>Object.values(s.accounts).reduce((a,x)=>a+BigInt(x.balance),BigInt(s.poolDust));
const grant=(state,who)=>({...state.accounts[who],basis:hash(canonicalExport(state))});

// Reproduce the order of real demo events, including both sides of the
// transfer, instead of reading the latest controller into an old receipt.
export function records(){
  const books=[createState(seed)],charges=[];
  for(const item of write){
    const prev=books.at(-1),{actor,kind}=item;
    const {controller,epoch,nonce}=prev.accounts[actor];
    const intent={id:'event'+books.length,controller,epoch,nonce,...item};
    const quote=previewAction(prev,intent),next=applyAction(prev,intent);
    const r=next.receipts.at(-1);
    need(quote.fee===r.fee&&equal(r.allocations,quote.allocations)&&balance(prev)===balance(next),
      'DEMO_BILL');
    const transfer=kind==='transfer';
    if(transfer){
      const a=prev.accounts[actor],b=next.accounts[actor];
      need(a.epoch+1===b.epoch&&a.controller!==b.controller&&a.balance===b.balance&&
        a.stake===b.stake&&r.fee==='0','HANDOFF');
    }
    charges.push({kind,acting:owner(prev,actor),cost:r.fee,
      recipients:r.allocations.map(x=>({atPayment:owner(prev,x.account),reason:x.reason,amount:x.amount})),
      residual:r.poolDustAdded});
    const raw=canonicalExport(next);
    const back=rebuild(seed,JSON.parse(raw));
    need(canonicalExport(back)===raw,'REPLAY');
    books.push(back);
  }
  const writer=owner(books[0],'mist');
  const first=charges[1].recipients.find(r=>r.reason==='recipient');
  const next=charges[3].recipients.find(r=>r.reason==='recipient');
  need(equal(first.atPayment,writer)&&equal(next.atPayment,owner(books[3],'mist'))&&
    !equal(next.atPayment,writer)&&books[6].posts[0].author===writer[0],'ATTRIBUTION');
  // Using the current nonce deliberately isolates the ownership check.
  function tryOld(at,controller,epoch){
    const b=books[at],prior=canonicalExport(b);
    const post={id:'expired',kind:'caw',text:'old instruction',actor:'mist',controller,epoch,
      nonce:b.accounts.mist.nonce};
    const codes=[previewAction,applyAction].map(f=>{
      try{f(b,post);return 'ACCEPTED'}catch(e){return e.code}
    });
    need(canonicalExport(b)===prior&&codes[0]===codes[1],'REFUSAL');
    return codes[0];
  }
  const away=tryOld(3,writer[1],0),returned=tryOld(5,writer[1],0);
  need(away==='STALE_CONTROLLER'&&returned==='STALE_EPOCH','STALE_AUTHORITY');
  return {books,charges,writer,away,returned};
}

const pair=book=>['mist','fern'].map(k=>owner(book,k));
export function notice(book,sender,recipient=sender){
  need(typeof sender==='boolean'&&typeof recipient==='boolean','NOTICE');
  return {pair:pair(book),sender,recipient,scope:'demo-empty-mailbox',price:'0'};
}

// Abstract eligibility only. A past reader can keep a copy. This is NOT a
// recovery protocol. Decisions cannot deliver data or establish consent.
export function mailbox(book,earlier,statement,reader,ready){
  needFields(ready,['completeHistory','newDevice','freshAcceptance','independentStorage']);
  need(Object.values(ready).every(v=>typeof v==='boolean'),'SIMULATED_ASSUMPTIONS');
  canonicalExport(book);canonicalExport(earlier);
  const pairAtWrite=pair(earlier),atView=pair(book);
  const intended=equal(statement,notice(earlier,true));
  const currentParty=equal(reader,atView[0])||equal(reader,atView[1]);
  need(book.events.length>=earlier.events.length&&equal(book.events.slice(0,earlier.events.length),earlier.events),
    'UNRELATED_HISTORY');
  const current=currentParty&&Object.values(ready).every(Boolean);
  return {
    result:!currentParty?'WRONG_PERIOD_OR_READER':!intended?'NO_BILATERAL_NOTICE':
      !current?'MISSING_EVIDENCE':equal(pairAtWrite,atView)?'UNCHANGED_PAIR_MODEL':'INHERITANCE_MODEL_ONLY',
    reuseConversation:current&&intended&&equal(pairAtWrite,atView),
    oldCopiesRevocable:false,accessGranted:false,publicWhispersPrivate:false,liveMessaging:false
  };
}
export const readiness=()=>({completeHistory:true,newDevice:true,freshAcceptance:true,independentStorage:true});
export const factors=()=>Object.fromEntries(controls.map(k=>[k,true]));

// The hypothetical right is indivisible. All existing public history stays
// in its original order. A stake weight is a parameter, never extra credit.
export function begin(book){
  const a=grant(book,'mist');
  return {identity:a.name,controller:a.controller,epoch:a.epoch,baseNonce:a.nonce,position:a.basis,
    serial:0,weight:a.stake,initial:a.balance,source:a.balance,next:'0',removed:'0',active:1,prepared:null};
}
const valid=s=>{
  need(s.active===1||s.active===2,'GENERATION');
  need([s.initial,s.source,s.next,s.removed,s.weight].every(x=>typeof x==='string'&&
    /^(0|[1-9][0-9]{0,77})$/.test(x)),'TEST_AMOUNTS');
  need((s.active===1?s.next==='0':s.source==='0'&&s.prepared===null)&&
    BigInt(s.source)+BigInt(s.next)+BigInt(s.removed)===BigInt(s.initial),'EXCLUSIVITY');
};
export function request(s,action){
  valid(s);
  const actionFields={
    prepare:{target:'second-device'},cancel:{target:'discard'},
    settle:{target:'second-device'},withdraw:{target:s.controller},
    transfer:{target:'device-jade'}
  };
  need(Object.hasOwn(actionFields,action),'UNSUPPORTED_ACTION');
  return {action,source:'trial-a',destination:'trial-b',chain:'one-local-history',
    policy:'generation-decision-1',owner:s.controller,name:s.identity,epoch:s.epoch,
    baseNonce:s.baseNonce,serial:s.serial,basis:s.position,amount:s.source,weight:s.weight,
    begins:20,ends:50,...actionFields[action]};
}

export function change(s,proposal,at=now,assumed=factors()){
  valid(s);
  needFields(assumed,controls);
  for(const k of controls)need(assumed[k]===true,'UNRESOLVED_'+k);
  need(s.active===1,'SOURCE_RETIRED');
  need(proposal&&equal(proposal,request(s,proposal.action)),'NEW_REVIEW_REQUIRED');
  need(Number.isSafeInteger(at)&&at>=proposal.begins&&at<=proposal.ends,'TRIAL_WINDOW');
  const after={...s,serial:s.serial+1,prepared:null};
  switch(proposal.action){
    case 'prepare':
      need(!s.prepared&&s.source!=='0','ALREADY_RESERVED_OR_EMPTY');
      after.prepared=request(after,'settle');
      break;
    case 'settle':
      need(s.prepared&&equal(s.prepared,proposal),'NO_PREPARATION');
      // One modeled transition, no separately redeemable balance snapshot.
      Object.assign(after,{source:'0',next:s.source,active:2});
      break;
    case 'cancel':
      need(s.prepared,'NO_PREPARATION');
      break;
    case 'withdraw':
      need(s.source!=='0','EMPTY');
      Object.assign(after,{source:'0',removed:s.initial});
      break;
    case 'transfer':
      need(s.controller!==proposal.target,'SAME_HOLDER');
      Object.assign(after,{controller:proposal.target,epoch:s.epoch+1,baseNonce:s.baseNonce+1});
      break;
  }
  valid(after);
  return after;
}

// A toy journal is compared with two pinned references supplied by the
// exercise. A pin is an input, never an independent observation by itself.
export function trace(start,actions){
  need(Array.isArray(actions)&&actions.length<=8,'LIMIT');
  let state=start;
  const events=actions.map(action=>{
    const proposed=request(state,action);
    state=change(state,proposed);
    return proposed;
  });
  const raw=JSON.stringify({schema:'authority-review-1',start,events,end:state});
  return {raw,tip:hash(raw)};
}
export function reopen(start,raw,first,second){
  need(typeof raw==='string'&&raw.length<=16384&&hash(raw)===first&&first===second,'TIP_CONFLICT');
  const {schema,events}=JSON.parse(raw);
  need(schema==='authority-review-1'&&Array.isArray(events)&&events.length<=8,'EVENTS');
  let s=start;
  for(const event of events)s=change(s,event);
  need(raw===JSON.stringify({schema,start,events,end:s}),'OTHER_HISTORY');
  return s;
}

// Explore short competing orders. A refused request must leave the
// previous state untouched. Counts are edges in this one bounded model.
export function explore(start,limit=5){
  need(Number.isSafeInteger(limit)&&limit>=1&&limit<=5,'LIMIT');
  const seen={attempts:0,applied:0,refused:0,settlements:0,withdrawals:0,transfers:0};
  function walk(s,depth){
    valid(s);
    if(s.active===2)need(s.source==='0'&&s.next===s.initial,'COUNTED_TWICE');
    if(depth===0)return;
    for(const kind of ['prepare','settle','withdraw','transfer','cancel']){
      const prior=JSON.stringify(s),event=request(s,kind);
      ++seen.attempts;
      let result;
      try{result=change(s,event)}catch(e){
        need(['SOURCE_RETIRED','NO_PREPARATION','SAME_HOLDER','EMPTY','ALREADY_RESERVED_OR_EMPTY']
          .includes(e.message),'UNEXPECTED_REFUSAL');
        ++seen.refused;
      }
      need(JSON.stringify(s)===prior,'PARTIAL_WRITE');
      if(!result)continue;
      ++seen.applied;
      if(kind==='settle')++seen.settlements;
      if(kind==='withdraw')++seen.withdrawals;
      if(kind==='transfer')++seen.transfers;
      walk(result,depth-1);
    }
  }
  walk(start,limit);
  need(seen.attempts===seen.refused+seen.applied,'COUNT');
  return seen;
}

export function report(){
  const {books,writer,away,returned,charges}=records();
  const before=books[2],start=begin(before);
  const accepted=trace(start,['prepare','settle']);
  const changed=trace(start,['prepare','transfer']);
  const resolve=r=>reopen(start,r.raw,r.tip,r.tip);
  const message=notice(before,true);
  const cases=[2,3,4,5,6].map(n=>{
    const book=books[n];
    return {after:n,current:owner(book,'mist'),
      originalSession:mailbox(book,before,message,writer,readiness()).result,
      replacement:mailbox(book,before,message,owner(book,'mist'),readiness()),
      withoutConsent:mailbox(book,before,notice(before,false),owner(book,'mist'),readiness()).result};
  });
  const transfers=books.map((b,i)=>({after:i,owner:owner(b,'mist'),
    credit:b.accounts.mist.balance,weight:b.accounts.mist.stake}));
  return {scope:'LOCAL_DISPLAY_AND_POLICY_ONLY',denomination:'trial atoms (10^18 per unit)',
    observedDemo:{writer,away,returned,charges,transfers},
    hypothetical:{cases,orders:explore(start),settled:resolve(accepted),transferred:resolve(changed),
      unsafeCopyPlusOriginal:(2n*BigInt(start.source)).toString(),upperBound:start.initial,
      twoPinsReusedForDemonstration:true},
    authorityAuthenticated:false,independentCustody:false,publicFinality:false,proofChecked:false,
    messagesDecrypted:0,messagesSent:0,liveMessaging:false,signingEnabled:false,executableMigration:false,
    communityAgreement:false,releaseAuthorized:false};
}
