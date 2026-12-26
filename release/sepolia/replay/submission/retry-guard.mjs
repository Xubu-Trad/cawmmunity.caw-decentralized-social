// Offline review for one pinned three-name fixture. This module has no RPC
// client, signer, calldata constructor or broadcast transition.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';

const amount = n => typeof n==='string' && /^(0|[1-9][0-9]{0,77})$/.test(n) && BigInt(n)<(1n<<256n);
const second = n => Number.isSafeInteger(n) && n>=0;
const hex = (value, n) => typeof value==='string' && value.length===2+n*2 && /^0x[0-9a-f]+$/.test(value);
const addr = a => hex(a,20)&&!/^0x0+$/.test(a);
const root = a => hex(a,32);
const raw = x => BigInt(x);
const charge = 5000n*10n**18n;
function requireFields(x,keys){
  assert(x && Object.getPrototypeOf(x)===Object.prototype &&
    same(Object.keys(x).sort(),keys.split(' ').sort()),'review fields');
}
function read(state) {
  requireFields(state,'Policy Ledger EnvelopeSender EnvelopeSenderNonce EnvelopeSenderWei');
  const {Policy:p,Ledger:b}=state;
  requireFields(p,'Kind Owner Epoch ActionNonce AuthorityNonce RuntimeHash Target TargetRuntimeHash');
  requireFields(b,'Credits Stakes Nonces Owners Epochs Dust Messages Total');
  for(const k of ['Credits','Stakes','Nonces','Owners','Epochs']){
    assert(Array.isArray(b[k]) && b[k].length===3 &&
      [...b[k]].every(k==='Owners'?addr:amount),'three name ledger');
  }
  assert([b.Dust,b.Messages,b.Total,p.AuthorityNonce,state.EnvelopeSenderNonce,
    state.EnvelopeSenderWei].every(amount) && addr(state.EnvelopeSender),'amounts');
  assert(b.Credits.map(raw).reduce((a,b)=>a+b)===raw(b.Total),'credit total');
  assert(p.Owner===b.Owners[0] && p.Epoch===b.Epochs[0] && p.ActionNonce===b.Nonces[0],
    'different authority readings');
  assert(['external','contract','delegated'].includes(p.Kind) && root(p.RuntimeHash),'owner code');
  if(p.Kind==='delegated')assert(addr(p.Target)&&root(p.TargetRuntimeHash),'delegate code');
  else assert(p.Target===''&&p.TargetRuntimeHash==='','unexpected delegate');
}
function verify(plan){
  requireFields(plan,'Chain Probe AttemptHash CalldataHash MaxNativeWei NativePayer NativeNonce Terms');
  const t=plan.Terms;
  requireFields(t,'Action Text OwnerEpoch ActionNonce ValidAfter Deadline PoolCommitment');
  assert(plan.Chain===31337 && addr(plan.Probe) && addr(plan.NativePayer) && root(plan.AttemptHash) &&
    root(plan.CalldataHash) && amount(plan.NativeNonce) && amount(plan.MaxNativeWei) &&
    raw(plan.MaxNativeWei)>0n && t.Action==='post from ID 1' && typeof t.Text==='string' &&
    t.Text.isWellFormed() && t.Text.length>0 && [...t.Text].length<=420 && root(t.PoolCommitment) &&
    [t.ActionNonce,t.OwnerEpoch].every(amount) && second(t.ValidAfter) && second(t.Deadline) &&
    t.ValidAfter<t.Deadline,'expected fixed local post');
}
function canonical(x){
  if(x===null||typeof x!=='object')return x;
  if(Array.isArray(x))return x.map(canonical);
  return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
}
function pin(data){
  return createHash('sha256').update('CAW/offline-wallet-comparison/v1\0')
    .update(JSON.stringify(canonical(data))).digest('hex');
}

function destinations(b) {
  const [,a,c]=b.Stakes.map(raw),weight=a+c;
  assert(weight>0n && raw(b.Stakes[0])===0n,'outside measured pool');
  const id2=charge*a/weight,id3=charge*c/weight;
  return {payerId:1,charge:String(charge),recipients:[id2,id3].map((part,i)=>({
    id:i+2,owner:b.Owners[i+1],epoch:b.Epochs[i+1],amount:String(part)})),dust:String(charge-id2-id3)};
}

// The caller must obtain the review pin separately. An untrusted new carrier
// may never choose the prior snapshot or authenticate its own replacement.
export function snapshot(plan,state,at) {
  verify(plan); read(state); assert(second(at),'review time');
  const quotation={plan,state,at,distribution:destinations(state.Ledger)};
  return {quotation:structuredClone(quotation),pin:pin(quotation)};
}
export function compare(quotation,priorPin,requested,fresh,at) {
  requireFields(quotation,'plan state at distribution');
  const {plan,state}=quotation;
  assert(pin(quotation)===priorPin && snapshot(plan,state,quotation.at).pin===priorPin,'changed prior review');
  verify(requested); read(fresh);
  assert(second(at)&&at>=quotation.at,'clock moved backwards');
  const reasons=[];
  const reject=(b,msg)=>{if(b)reasons.push(msg)};
  const terms=plan.Terms, a=state.Policy,b=fresh.Policy;
  reject(!same(plan,requested),'ENVELOPE_OR_TERMS');
  reject(quotation.at<terms.ValidAfter||at<terms.ValidAfter||at>=terms.Deadline,'TIME_WINDOW');
  reject(a.Kind!==b.Kind||a.Owner!==b.Owner,'OWNER_OR_KIND');
  reject(a.Epoch!==b.Epoch||b.Epoch!==terms.OwnerEpoch,'OWNERSHIP_PERIOD');
  reject(a.ActionNonce!==b.ActionNonce||b.ActionNonce!==terms.ActionNonce,'ACTION_NONCE');
  reject(a.AuthorityNonce!==b.AuthorityNonce,'AUTHORITY_NONCE');
  reject(a.RuntimeHash!==b.RuntimeHash,'OWNER_CODE');
  reject(a.Target!==b.Target,'DELEGATION_TARGET');
  reject(a.TargetRuntimeHash!==b.TargetRuntimeHash,'DELEGATION_CODE');
  reject(!same(state.Ledger,fresh.Ledger),'ACCOUNT_OR_PAYEES');
  reject(raw(fresh.Ledger.Credits[0])<charge,'INSUFFICIENT_CREDIT');
  for(const [field,required,reason] of [
    ['EnvelopeSender',plan.NativePayer,'PAYER'],
    ['EnvelopeSenderNonce',plan.NativeNonce,'PAYER_NONCE'],
  ])reject(state[field]!==required||fresh[field]!==required,reason);
  reject(state.EnvelopeSenderWei!==fresh.EnvelopeSenderWei,'PAYER_BALANCE_CHANGED');
  reject(raw(fresh.EnvelopeSenderWei)<raw(plan.MaxNativeWei),'GAS_BUDGET');
  // Same-address contract wallets may change policy in storage, with no
  // observable code change. The only next step is a fresh execution check.
  return {decision:reasons.length?'REVIEW_AGAIN':'REQUIRES_SIMULATION',reasons,
    reviewed:structuredClone(quotation.distribution),maxNativeWei:plan.MaxNativeWei,
    maySend:false,signingEnabled:false,publicFunds:false};
}
