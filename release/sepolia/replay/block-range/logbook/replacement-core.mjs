// Recover the result of a completed private comparison after losing both
// workstations. No account identifier, log or archived answer in a ticket.
// A ticket is a private check value, not proof of who ran either reader.
import {need} from '../state/trie.mjs';
import {distinct,digest} from './custody-visit.mjs';
import {audit,profile,context,recordPin,same,stages,fields,reveal,restoredHashes} from './range-pair.mjs';
import {project} from './reading-model.mjs';

function planFor(x){
  const {mode,revision,height,round,reference,pins}=x;
  const plan=context(mode,revision,height,round,reference,x.itinerary);
  need(Array.isArray(pins)&&pins.length===stages.length,'all six witness records');
  distinct([plan,round,reference,...(x.itinerary?[x.itinerary]:[]),...pins]);
  return plan;
}
function ticket(x,result,side){
  fields(result,'book account activity');
  const plan=planFor(x);
  distinct([plan,...x.pins,result.book,result.account,result.activity]);
  return digest('reopen-journal/1',plan,x.pins,side,result);
}

// The witness takes no account, original archive, machine secret or name.
// Both freeze commitments must open to the same answer. Verify every
// separately retained stage, not just the last entry of a submitted log.
export function issue(x,rows){
  audit(rows,planFor(x),x.pins[5],'compare');
  need(same(rows.map(recordPin),x.pins),'witness record changed');
  return ticket(x,rows[5].data[0].result,'witness');
}

// Each holder can corroborate the witness privately from their own
// answer. This is not a substitute for checking both openings above.
export function corroborate(x,opening,side,frozen){
  fields(opening,'type who result mask');
  need((side==='a'||side==='b')&&opening.type==='private-opening'&&opening.who===side,
    'own original opening');
  audit(frozen,planFor(x),x.pins[4],'freeze');
  const i=side==='a'?0:1;
  need(same(frozen.map(recordPin),x.pins.slice(0,5)),'lost witness event');
  reveal(frozen,frozen[1].data[i],{held:frozen[4].data[i],opening});
  return ticket(x,opening.result,side);
}
export function checkSources(x,expected){
  fields(expected,'witness a b');
  distinct([planFor(x),x.reference,x.round,...x.pins,...Object.values(expected)]);
}

// For unlike stores, preserve a digest of these nine independently
// delivered values *before* decommissioning the stations. This is only
// a consistency check. No ticket names a signer or gives access.
export function mixedReceipt(x,expected){
  need(x.mode==='mixed-practice'||x.mode==='mixed-reopened','mixed stations only');
  checkSources(x,expected);
  return digest('reopen-mixed/1',planFor(x),x.pins,expected);
}

export function confirm(x,expected,result){
  checkSources(x,expected);
  need(Object.entries(expected).every(([side,p])=>p===ticket(x,result,side)),'recovered comparison disagrees');
}

// These objects must come from a fresh full replay and a second
// name-specific replay. Never consume old exported account or view JSON.
export function restoredJournal(x,expected,book,local,binding){
  checkSources(x,expected);
  const policy=profile(x.mode,x.height),r=book.report;
  need(book.programAndHistory===x.reference&&r.blocks===x.height&&
    r.transactionAssociation===policy.linked&&(!policy.linked||
      r.signaturesChecked===r.receiptCount&&r.bodyBlocks===r.blocks)&&
    (policy.practice||r.scope!=='DERIVED_PRACTICE_ONLY'),'wrong trial or missing signatures');
  if(policy.paired){
    need(same(r.checkedStorageHeights,x.height===12?[11,12]:[97,170])&&
      r.storagePolicy===(x.mode.startsWith('legacy-')?'legacy-zero':'paths')&&
      r.originalComparisonViews===x.height-4&&r.scope!=='DERIVED_PRACTICE_ONLY',
      'missing either storage point');
  }else need(r.checkedStorageHeights===undefined,'additional storage claim');
  const result=restoredHashes(x.pins[3],book,local);
  confirm(x,expected,result);
  const view=project(book,local,binding);
  return {...view,reopenedComparison:true,reopenedPractice:policy.practice};
}
