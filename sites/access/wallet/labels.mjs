// Read only the fixed display lines produced by the pinned English adapter.
// Never turn text back into an operation. A review with an unknown field cannot
// be shown as complete. Every substituted value is taken verbatim from a line.
import {format} from './locale.mjs';

const decimal='(?:0|[1-9][0-9]*)(?:\\.[0-9]{1,18})?';
const types={
  number:'[0-9]+',start:'[0-9]+',end:'[0-9]+',name:'[a-z0-9]{1,64}',id:'0x[0-9a-f]{64}',
  amount:decimal,direct:decimal,pending:decimal,address:'0x[0-9a-fA-F]{40}',
  origin:'http://127\\.0\\.0\\.1:[0-9]{1,5}',utc:'[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9:]{8} UTC',
  body:'"[\\s\\S]*"'
};
export const operations=['claim','fund','register','deposit','withdraw','stake','unstake','publish','like','recaw','follow','move'];
function matcher(s){
  const pattern=s.split(/(\{\w+\})/g).map(part=>{
    if(!part.startsWith('{'))return part.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
    const key=part.slice(1,-1);
    if(!Object.hasOwn(types,key))throw Error('Unknown wallet value');
    return '(?<'+key+'>'+types[key]+')';
  }).join('');
  return new RegExp('^'+pattern+'$','u');
}
export function messages(en){
  const prepared=Object.entries(en).filter(([key])=>/^(wallet|review)\./.test(key))
    .map(([id,text])=>[id,matcher(text)]);
  function identify(text,subset){
    for(const [id,pattern] of prepared){
      if(subset && !subset.has(id))continue;
      const match=pattern.exec(text);
      if(!match)continue;
      const args=match.groups||{};
      if(format(en[id],args)!==text)throw Error('Incomplete field');
      if('body' in args && (typeof JSON.parse(args.body)!=='string'||JSON.stringify(JSON.parse(args.body))!==args.body))
        throw Error('Body must be original JSON');
      return {id,args};
    }
    throw Error('Unrecognized field');
  }
  const allowed=new Set('claim fund token gas from register nft epoch move loss deposit withdraw stake unstake spend stakers split content follow post payee receiver network nonce period expires payer whole available principal history personal adjust'.split(' ').map(s=>'review.'+s));
  // Strict display grammar. Identical fields are not a license to fill in a
  // missing warning. Values never come from the language picker or draft.
  function lines(original,op){
    if(!operations.includes(op)||!Array.isArray(original)||original.length>32)throw Error('Invalid review');
    const direct=op==='claim'||op==='fund';
    const header=direct?null:/^([A-Za-z]+) · @([a-z0-9]{1,64})$/.exec(original[0]);
    if(!direct && (!header || header[1] !== (op==='recaw'?'reCAW':op)))throw Error('Wrong operation');
    const items=original.slice(direct?0:1).map(line=>identify(line,allowed));
    const ids=items.map(item=>item.id.slice(7)).join(' ');
    const fields={
      claim:'claim token gas from',fund:'fund token gas from',
      register:'register nft',move:'whole available principal history personal adjust epoch move loss',
      deposit:'epoch deposit',withdraw:'epoch withdraw',stake:'epoch stake',unstake:'epoch unstake',
      publish:'epoch spend stakers content',follow:'epoch spend split follow receiver',
      like:'epoch spend split post receiver',recaw:'epoch spend split post receiver'
    };
    const suffix=direct?'':' network nonce period payer expires'+(['like','recaw','follow'].includes(op)?' payee':'');
    if(ids!==fields[op]+suffix)throw Error('Review layout changed');
    return {items,header};
  }
  return {identify,lines};
}
