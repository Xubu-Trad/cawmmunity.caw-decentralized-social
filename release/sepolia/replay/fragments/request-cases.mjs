// Re-run the ordinary planner's data interface against the later public
// proofs, without making any claim that these are the earlier parent states.
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';
import {openFragments} from './store.mjs';
import {packRaw,resolveRequests} from './repair.mjs';

function check(ok){if(!ok)throw Error('repair check failed')}
function refuses(run){
  let rejected=false;
  try{run()}catch{rejected=true}
  check(rejected);
}
export function checkRepair(records,programs,parent){
  const selector={blockHash:parent.hash,requireCanonical:true};
  const asks=records.map((p,i)=>({method:'eth_getProof',name:'proof-'+i+'-0.json',
    params:[p.address,p.storageProof.map(s=>s.key),selector]}));
  const codes=records.slice(0,2).map(p=>({method:'eth_getCode',name:'code-'+p.codeHash+'.json',
    params:[p.address,selector]}));
  const {address,storageProof:[slot]}=records[0];
  const sibling={method:'eth_getProof',name:'sibling-'+hash(slot.proof.at(-1))+'.json',
    params:[address,[slot.key],selector]};
  const requests=[...asks,...codes,sibling];
  function tryInputs(input,req=requests){
    const store=openFragments(input);
    const out=new Map();
    const report=resolveRequests(store,parent,req,(name,value)=>out.set(name,value));
    check(out.size===report.written);
    check(report.written+report.unresolved===req.length);
    return {report,out};
  }
  const pieces=packRaw([...records,...programs]);
  const split=[0,1].map(n=>({nodes:pieces.flatMap(p=>p.nodes).filter((_,i)=>i%2===n),code:[programs[n]]}));
  const {out,report}=tryInputs(split.reverse());
  check(report.written===requests.length&&report.missing.length===0);
  for(const [i,p] of records.entries()){
    const rebuilt=out.get(asks[i].name);
    for(const k of ['address','balance','nonce','storageHash','codeHash'])check(rebuilt[k]===p[k]);
    check(JSON.stringify(rebuilt.accountProof)===JSON.stringify(p.accountProof));
    for(const [j,entry] of rebuilt.storageProof.entries()){
      const actual=p.storageProof[j];
      check(actual.key===entry.key&&actual.value===entry.value);
      check(JSON.stringify(entry.proof)===JSON.stringify(actual.proof));
    }
  }
  for(const [i,q] of codes.entries())check(out.get(q.name)===programs[i]);
  check(out.get(sibling.name).storageProof[0].value===slot.value);
  const absent=tryInputs(packRaw(records));
  check(absent.report.unresolved===2&&absent.report.missing.every(m=>m.kind==='code'));
  const lost=pieces.map(p=>({...p,nodes:p.nodes.filter(raw=>hash(raw)!==parent.stateRoot)}));
  const incomplete=tryInputs(lost).report;
  check(!incomplete.written&&incomplete.missing.length===1&&incomplete.missing[0].hash===parent.stateRoot);
  check(incomplete.missing[0].blocked===requests.length&&incomplete.missing[0].firstFile==='proof-0-0.json');
  const repaired=tryInputs([...lost,{nodes:[records[0].accountProof[0]],code:[]}]);
  check(repaired.report.written===requests.length&&!repaired.report.unresolved);
  const alternative={...selector,blockHash:hash('0x1234')};
  const incorrect=[
    [asks[0],asks[0]],[{...asks[0],method:'eth_call'}],[{...asks[0],name:'../other.json'}],
    [{...asks[0],params:[address,[],alternative]}],
    [{...codes[0],name:codes[1].name}],[{...sibling,name:'sibling-'+hash('0x80')+'.json'}],
    [{...asks[0],params:[address,[slot.key],{...selector,requireCanonical:false}]}]
  ];
  for(const bad of incorrect)refuses(()=>tryInputs(pieces,bad));
  return {proofBatches:asks.length,storageOpenings:records.reduce((n,p)=>n+p.storageProof.length,0),
    codeRequests:codes.length,additionalPathChecks:1,missingCodeRecords:absent.report.unresolved,
    missingCommonNode:incomplete.missing[0],repaired:repaired.report.written,
    invalidRequestsRefused:incorrect.length};
}
