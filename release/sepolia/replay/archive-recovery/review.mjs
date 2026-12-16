// The receiver supplies the option. No packet or witness can choose a binary.
// Observer code, policy and inputs are all pinned independently.
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';
import {requireObserver} from '../portable-inputs/measure.mjs';

const option='--operator-reviewed-binary';
const digest=x=>typeof x==='string' && /^[0-9a-f]{64}$/.test(x);
const errors={
  option:'Use one trailing --operator-reviewed-binary SHA256 only with an observer replay.',
  config:'Set CAW_ETHREX and the independently reviewed CAW_ETHREX_SHA256.',
  different:'The operator SHA must equal the separate CAW_ETHREX_SHA256 pin.',
  review:'This build needs an explicit reviewer pin. Append --operator-reviewed-binary SHA256 after independent review.',
  bytes:'The local Ethrex executable does not match the reviewed SHA-256.',
  observer:'Use a clean observer at b8de209b99eed81887318a874c4b4d8bddd83c2c with its own three npm installs.'
};

function requireLocal(ok,message){if(!ok)throw new Error(message)}

export function splitReview(args,allowed){
  const first=args.findIndex(x=>x.startsWith('--'));
  if(first<0)return {paths:args.slice(),review:[]};
  const review=args.slice(first);
  requireLocal(allowed && review.length===2 && review[0]===option && digest(review[1]),errors.option);
  return {paths:args.slice(0,first),review};
}

export function selectBinary(reviewedBinary,review,env=process.env){
  requireLocal(Array.isArray(review) && (!review.length || review.length===2 &&
    review[0]===option && digest(review[1])),errors.option);
  const expected=env.CAW_ETHREX_SHA256;
  requireLocal(env.CAW_ETHREX && digest(expected),errors.config);
  if(review.length)requireLocal(review[1]===expected,errors.different);
  let approved;
  try{approved=reviewedBinary(review,expected)}
  catch{throw new Error(errors.review)}
  requireLocal(approved===expected,errors.different);
  requireLocal(sha(snapshot(env.CAW_ETHREX,64*1048576))===approved,errors.bytes);
  return approved;
}

// Check the pin before the long proof assembly. Both execution paths will
// additionally re-check the bytes used to run each guest.
export async function checkReview(observer,review){
  let source;
  try{source=requireObserver(observer)}
  catch{throw new Error(errors.observer)}
  const api=await import(pathToFileURL(join(source,'reviewed.mjs')).href);
  return selectBinary(api.reviewedBinary,review);
}

// Do not print arbitrary errors. A rejected input may include full directories,
// untrusted provider bytes or local configuration in the assertion detail.
export function diagnostic(error){
  if(Object.values(errors).includes(error?.message))return error.message;
  if(error?.code==='ENOENT')return 'A required local file or program is missing.';
  if(error?.code==='EACCES')return 'A required local file or program is not accessible.';
  if(error?.code==='ERR_MODULE_NOT_FOUND')return 'Check all three npm installs on both checkouts.';
  return 'Local check failed. Inspect the last reported stage and replay inputs.';
}
