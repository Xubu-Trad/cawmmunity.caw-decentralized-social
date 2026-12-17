// Local retention experiment for two captures that commit to the same
// publication history. No name is required. No auxiliary file supplies a pin.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {input} from './state.mjs';
import {split,recover} from './pieces.mjs';
import {need} from './trie.mjs';

export function comparePieces(earlier,later,pins,ordinaryHeaders) {
  const a=split(earlier),b=split(later);
  const {point,end}=pins;
  need(point<end&&ordinaryHeaders.length>0&&ordinaryHeaders.length<=8,'two heights');
  const rows=b.posts.toString().trimEnd().split('\n');
  need(rows.length>0&&rows.length<=2048,'published records');
  const retained=rows.map(s=>Buffer.from(s+'\n')).reverse();
  const head=retained.pop();
  need(JSON.parse(head)[1]===1,'first sequence');
  const broken=JSON.parse(head);
  broken[2][2]+='!';
  const altered=Buffer.from(JSON.stringify(broken)+'\n');
  const partial=[...ordinaryHeaders,...retained,altered];
  // The original header files and the earlier complete post file are absent.
  // Withhold the genuine first preimage until the base failure is observed.
  assert.throws(()=>recover([...partial,a.state],pins),/missing publication 1/);
  assert.throws(()=>recover([...partial,head,b.state],pins),new RegExp('missing storage at '+point+'$'));
  assert.throws(()=>recover([a.state,b.posts],pins),new RegExp('missing header '+end+'$'));
  const canon=recover([...partial,b.state,head,a.state],pins);
  assert.deepEqual(canon,earlier);
  const reverse=recover([a.posts,b.state,...ordinaryHeaders],{...pins,point:end});
  assert.deepEqual(reverse,later);
  return {scope:'LOCAL_OFFLINE_REASSEMBLY',point,end,authenticatedHeaderLinks:end-point,
    replacedPostRecords:rows.length,refusals:['changed publication 1','wrong-height storage','absent headers'],
    byteEqualAtBothHeights:true,accountNameUsedToAssemble:false,
    headerSource:'HASH_ONLY_PROJECTION_OF_RETAINED_ORDINARY_BLOCKS',
    networkDuringRecovery:false,separateCustodyEstablished:false,publicFinality:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [first,last,p,n,tip,binding,...paths]=process.argv.slice(2);
    need(paths.length>0&&paths.length<=8,'header files');
    const value=comparePieces(input(first),input(last),{point:Number(p),end:Number(n),tip,binding},paths.map(input));
    console.log(JSON.stringify(value,null,2));
  }catch{
    console.error('INCOMPLETE. Check the two private state files, historical header responses and pins.');
    process.exitCode=1;
  }
}
