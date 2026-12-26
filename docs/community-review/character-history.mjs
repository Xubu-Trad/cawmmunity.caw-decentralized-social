// Independent of the hosted Journal. Use the repository's public/model.mjs
// directly, so a change in the actual demonstration breaks this comparison.
import {createHash} from 'node:crypto';
import {createState,countCharacters,previewAction,applyAction,canonicalExport,rebuild} from '../../public/model.mjs';
import {measure,compareText,examples} from './character-review.mjs';

const seed={version:1,scenario:'appendix-demo-v1',accounts:['mist','ash','reed'].map((name,i)=>
  ({name,controller:'device-'+name,balance:'100000000000000000000000',stake:String(i+1)})),posts:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const need=(v,m)=>{if(!v)throw new Error(m)};
const actor=(id,kind,who,nonce)=>({id,kind,actor:who,controller:'device-'+who,epoch:0,nonce});
const transfer={...actor('move','transfer','mist',1),newController:'device-heir'};
const reactions=['like','recaw'].map((kind,i)=>({...actor(kind,kind,'ash',i),postId:'post-first'}));

export function writePractice(text){
  const state=createState(seed);
  const post={...actor('first','caw','mist',0),text};
  const planned=previewAction(state,post);
  need(planned.characterCount===measure(text).scalars,'preview length');
  let book=applyAction(state,post);
  need(book.receipts[0].fee===planned.fee&&JSON.stringify(planned.allocations)===
    JSON.stringify(book.receipts[0].allocations),'post bill');
  for(const item of [transfer,...reactions]){
    const pre=previewAction(book,item);
    const next=applyAction(book,item);
    const actual=next.receipts.at(-1);
    need(actual.fee===pre.fee&&JSON.stringify(actual.allocations)===JSON.stringify(pre.allocations),'different bill');
    if(item.kind==='transfer'){
      const from=book.accounts.mist,to=next.accounts.mist;
      need(from.balance===to.balance&&from.stake===to.stake,'changed money on transfer');
      const stale={...actor('old','caw','mist',to.nonce),epoch:to.epoch,text:'old'};
      let code='OK';
      try{applyAction(next,stale)}catch(e){code=e.code}
      need(code==='STALE_CONTROLLER','previous controller still authorized');
    }
    book=next;
  }
  const encoded=canonicalExport(book);
  return {encoded,retained:sha(encoded)};
}

// The demo post stores the account name. Read who controlled it at the
// original write from the preceding intent, never from the final name.
export function readPractice(encoded,outside){
  need(typeof encoded==='string'&&encoded.length<=131072&&outside===sha(encoded),'retained copy differs');
  const book=rebuild(seed,JSON.parse(encoded));
  need(canonicalExport(book)===encoded&&book.events.length===4,'different recovery');
  const writer=book.events[0].intent,holder=book.accounts.mist.controller;
  need(writer.kind==='caw'&&writer.actor==='mist'&&writer.controller==='device-mist'&&
    holder==='device-heir'&&book.accounts.mist.epoch===1&&book.posts[0].author===writer.actor,
    'writer or controller mismatch');
  const exact=compareText(writer.text,Buffer.from(book.posts[0].text));
  need(exact.same&&book.receipts[0].characterCount===exact.after.scalars,'text or length changed');
  const moved=book.events[1].intent;
  need(moved.kind==='transfer'&&moved.actor===writer.actor&&moved.newController===holder,'transfer order');
  const paid=book.events.slice(2).map(({intent,receipt})=>{
    need(intent.actor==='ash'&&intent.postId===book.posts[0].id&&receipt.target==='mist','reaction target');
    const credits=receipt.allocations.filter(r=>r.account==='mist');
    need(credits.length>0,'no credit for author name');
    return {kind:intent.kind,payer:intent.actor,debited:receipt.fee,
      recipient:receipt.target,recipientController:holder,credits,
      allocation:receipt.allocations,remainder:receipt.poolDustAdded};
  });
  need(paid.map(r=>r.kind).join('|')==='like|recaw','wrong action order');
  const {fee,allocations,poolDustAdded}=book.receipts[0];
  const {balance,stake,epoch,nonce}=book.accounts.mist;
  return {writer:writer.controller,holder,post:{fee,allocations,poolDustAdded},ending:{balance,stake,epoch,nonce},paid,textSHA256:exact.after.sha256,
    independentCustody:false,release:false};
}

export function rehearsal(){
  const accepted=[],heldBack=[];
  let bill,postTerms,ending;
  for(const {name,text} of examples()){
    const spec=measure(text);
    need(spec.scalars===countCharacters(text),'count changed');
    const result=spec.blankAfterTrim?'EMPTY_TEXT':spec.provisional?'OK':'TEXT_TOO_LONG';
    if(result!=='OK'){
      const prior=createState(seed);
      const old=canonicalExport(prior);
      const post={...actor('first','caw','mist',0),text};
      for(const fn of [previewAction,applyAction]){
        let code='OK';
        try{fn(prior,post)}catch(e){code=e.code}
        need(code===result&&canonicalExport(prior)===old,'unexpected refusal or side effect');
      }
      heldBack.push({name,result});continue;
    }
    const {encoded,retained}=writePractice(text);
    const reply=readPractice(encoded,retained);
    need(reply.textSHA256===spec.sha256,'round trip mismatch');
    if(bill)need(JSON.stringify(bill)===JSON.stringify(reply.paid),'unexplained fee difference');
    bill=reply.paid;
    postTerms=reply.post;ending=reply.ending;
    accepted.push(name);
  }
  return {restored:accepted.length,events:accepted.length*4,heldBack,
    writer:'device-mist',holder:'device-heir',postTerms,bill,ending,previousControllerRefusals:accepted.length,seeded:true,registrationTested:false,
    authenticatedOrigin:false,independentCustody:false,publicSigning:false};
}
