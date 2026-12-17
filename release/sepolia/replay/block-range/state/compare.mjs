// This comparison consumes a *separate* EELS replay as a test oracle.
// None of the expected names, balances or hashes enter the state proof.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {input} from './state.mjs';
import {readState} from './read.mjs';
import {need} from './trie.mjs';

function measure(view) {
  // independent.py emits sorted compact JSON. Reproduce ensure_ascii.
  const raw=JSON.stringify(view).replace(/[\x7f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  return createHash('sha256').update(raw).digest('hex');
}

export function compare(pointFile,point,end,tip,binding,executionFile,controlFile) {
  const reference=JSON.parse(input(executionFile));
  const control=JSON.parse(input(controlFile));
  need(reference.scope==='LOCAL_EELS_CANCUN_REPLAY'&&reference.terminalAccountsProved===4,'EELS');
  need(control.scope==='LOCAL_TWO_EXECUTION_READERS'&&control.terminalHash===tip
    &&reference.blocksSha256===control.blocksSha256&&reference.nodesSha256===control.nodesSha256,'control');
  const views=reference.views;
  need(views.at(-1).height===end&&views.at(-1).head===tip,'end');
  const measured=views.map(v=>({height:v.height,sha256:measure(v)}));
  assert.deepEqual(measured,control.accountViews);
  const v=views.find(w=>w.height===point);
  need(v&&Object.keys(v.names).length>0,'point');
  const file=input(pointFile);
  let published=0;
  for(const [name,record] of Object.entries(v.names)) {
    const result=readState(file,{point,end,tip,binding,name});
    const posts=record.posts?.map(({Block,...post})=>post)??null;
    assert.deepEqual(result.account,{...record,posts});
    assert.deepEqual(result.pool,{totalCredit:v.totalCredit,totalStaked:v.totalStaked,escrow:v.escrow});
    assert.equal(result.walletNonce,v.walletNonce);
    assert.equal(result.walletTokens,v.walletTokens);
    published+=posts?.length??0;
    assert.equal(result.checkedPublications,control.posts);
  }
  assert.equal(published,control.posts);
  const [,headers,nodes,accounts]=JSON.parse(file);
  return {scope:'LOCAL_STORAGE_COMPARISON',point,end,bytes:file.length,headers:headers.length,
    uniqueAccountNodes:nodes.length,storageWords:accounts.reduce((n,a)=>n+a[2].length,0),
    provedContracts:accounts.length,matchedNames:Object.keys(v.names).length,matchedPosts:published,
    comparisonViewSha256:measure(v),allFieldsAgreed:true,postHeightCompared:false,
    signedBodiesInStatePacket:false,operatorIndependenceProved:false,publicFinality:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [file,p,n,tip,binding,execution,control,...extra]=process.argv.slice(2);
    need(!extra.length&&control,'arguments');
    console.log(JSON.stringify(compare(file,Number(p),Number(n),tip,binding,execution,control),null,2));
  }catch{
    console.error('INCOMPLETE. Check the private packet, full replay, reference digests and separate pins.');
    process.exitCode=1;
  }
}
