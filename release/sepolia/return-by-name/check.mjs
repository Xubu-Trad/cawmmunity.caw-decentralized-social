import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {eth,sha} from '../pilot/roots.mjs';
import {offline as goEnvironment,cwd} from '../replay/onboard/source.mjs';
import {readByName} from './return.mjs';
import {offline} from './archive.mjs';
import {fresh} from './capture.mjs';

export function build(dir){
  const path=join(dir,'reader');
  execFileSync('go',['build','-mod=readonly','-o',path,fileURLToPath(new URL('independent.go',import.meta.url))],
    {cwd,env:goEnvironment(),timeout:240000});
  return path;
}
function geth(exe,input,anchor,name){
  const {status,stdout,stderr,error}=spawnSync(exe,[name,String(anchor.number),anchor.hash],
    {input,env:{},timeout:30000,encoding:'utf8',maxBuffer:1048576});
  if(error)throw error;
  assert.ok(status===0||status===1,'Geth did not complete');
  if(status===1){
    assert.equal(stdout,'');
    return {reason:stderr.trim()};
  }
  return JSON.parse(stdout);
}

async function controls(exe,data,artifacts,anchor,other){
  const expected={
    'wrong chain':'Unresolved chain or bounded search',
    'mismatched end pin':'Unsupported or disconnected local history',
    'outside 192-block bound':'Unresolved chain or bounded search',
    'different name':'Unresolved historical read',
    'noncanonical spelling':'Enter the exact registered username',
    'duplicate response':'Unexpected or conflicting read',
    'missing ancestor':'Unresolved historical read',
    'altered parent':'Header mismatch',
    'empty-looking transfer block':'Missing mined entries',
    'changed raw transaction':'Block entry mismatch at index 0',
    'missing exit receipt':'Unresolved historical read',
    'changed receipt outcome':'failed logs',
    'changed historical post':'ordered commitments',
    'substituted runtime':'Deployment check failed: TestCaw runtime template',
    'missing wallet proof':'Proof count',
    'changed nonce':'Ethereum state proof rejected: CLAIM.',
    'corrupt empty root witness':'Ethereum state proof rejected: UNUSED.',
    'missing account path':'Ethereum state proof rejected: MISSING_NODE.'
  };
  const checks=[];
  async function reject(label,mutate,why,pin=anchor,name='nightjar'){
    const rows=JSON.parse(data);
    const one=(method,want=()=>true)=>{
      const row=rows.find(([k,v])=>{
        const [m,args]=JSON.parse(k);
        return m===method&&want(v,args);
      });
      assert.ok(row,'Missing control fixture '+label);
      return row;
    };
    mutate(one,rows);
    const changed=JSON.stringify(rows);
    const result=geth(exe,changed,pin,name);
    assert.equal(result.reason,why,label);
    let rejected=false;
    try{
      const source=offline(changed);
      await readByName({rpc:source.rpc,anchor:pin,name,artifacts});
      source.complete();
    }catch(err){
      assert.equal(err.constructor,Error,label);
      assert.equal(err.message,expected[label],label);
      rejected=true;
    }
    assert.ok(rejected,label);
    checks.push(label);
  }
  const noop=()=>{};
  await reject('wrong chain',find=>{find('eth_chainId')[1]='0x1';},'chain');
  await reject('mismatched end pin',noop,'chain',{...anchor,hash:other.hash});
  await reject('outside 192-block bound',noop,'height',{...anchor,number:193});
  await reject('different name',noop,'missing end state',anchor,'daybreak');
  await reject('noncanonical spelling',noop,'name',anchor,'Nightjar');
  await reject('duplicate response',(find,rows)=>rows.push(find('eth_chainId')),'repeated row');
  await reject('missing ancestor',(find,rows)=>{
    rows.splice(rows.indexOf(find('eth_getBlockByHash',b=>b.number==='0x41')),1);
  },'header count');
  await reject('altered parent',find=>{
    find('eth_getBlockByHash',b=>b.number==='0x21')[1].parentHash=eth.ZeroHash;
  },'header');
  await reject('empty-looking transfer block',find=>{
    find('eth_getBlockByHash',b=>b.number==='0x14')[1].transactions=[];
  },'missing entry');
  await reject('changed raw transaction',find=>{
    find('eth_getRawTransactionByHash')[1]='0xc0';
  },'wire hash');
  await reject('missing exit receipt',(find,rows)=>{
    rows.splice(rows.indexOf(find('eth_getTransactionReceipt',r=>r.blockNumber==='0x63')),1);
  },'encoding');
  await reject('changed receipt outcome',find=>{
    find('eth_getTransactionReceipt',r=>r.blockNumber==='0x63')[1].status='0x0';
  },'ordered commitment');
  await reject('changed historical post',find=>{
    const r=find('eth_getTransactionReceipt',r=>r.blockNumber==='0x11')[1];
    const log=r.logs.find(x=>x.data.includes(eth.hexlify(eth.toUtf8Bytes('The watch begins.')).slice(2)));
    assert.ok(log);
    log.data=log.data.replace('54686520','58686520');
  },'ordered commitment');
  await reject('substituted runtime',find=>{find('eth_getCode')[1]='0x00';},'code mismatch');
  await reject('missing wallet proof',find=>{
    find('eth_getProof',p=>p.storageProof.length>0)[1].storageProof.pop();
  },'proof subject');
  await reject('changed nonce',find=>{
    find('eth_getProof',p=>p.storageProof.length>0)[1].storageProof[0].value='0x42';
  },'storage metadata');
  await reject('corrupt empty root witness',find=>{
    find('eth_getProof',p=>p.storageProof.some(x=>x.proof[0]==='0x80'))[1].storageProof[0].proof=['0x81'];
  },'empty trie encoding');
  await reject('missing account path',find=>{find('eth_getProof')[1].accountProof=[];},'node count');
  assert.deepEqual(checks,Object.keys(expected));
  return checks;
}

export async function compare({exe,local,dir,pins}){
  const artifacts=JSON.parse(readFileSync(local));
  const stages={},volatile={};
  let earlier,later,checks;
  for(const stage of ['before','after']){
    const path=join(dir,stage+'.json'),anchor=pins[stage];
    const data=readFileSync(path,'utf8');
    const result=fresh(local,path,'nightjar',anchor);
    const {report,recent,reads}=result;
    const {headers,transactions,reverted,accounts,words,snapshots}=geth(exe,data,anchor,'nightjar');
    assert.deepEqual(snapshots,report.snapshots);
    assert.equal(headers,anchor.number);
    assert.equal(reverted,2);
    assert.equal(transactions,stage==='before'?25:29);
    assert.equal(recent.status,'INCOMPLETE');
    assert.equal(recent.resend,false);
    const clean=snapshots.map(({owner,...row})=>{
      const from=report.owners[0].owner,to=report.owners[1].owner;
      assert.equal(owner,row.block<20?from:to);
      return {...row,holder:owner===to?'wallet':'seller'};
    });
    stages[stage]={headers,transactions,reverted,accounts,words,reads,
      pages:report.pages,earlierSearch:recent,snapshots:clean,
      operations:report.actions.map(x=>[x.block,x.operation]),
      posts:report.posts.map(x=>[x.block,x.epoch,x.body])};
    volatile[stage]={anchor,archiveSha256:sha(data),reportSha256:sha(JSON.stringify(report))};
    if(stage==='before')earlier=report;
    else{
      later=report;
      checks=await controls(exe,data,artifacts,anchor,pins.before);
    }
  }
  assert.deepEqual(later.snapshots.slice(0,earlier.snapshots.length),earlier.snapshots);
  assert.deepEqual(earlier.actions,later.actions.slice(0,1));
  assert.deepEqual(later.actions.map(a=>a.operation),['publish','unstake','withdraw']);
  assert.deepEqual(later.posts,earlier.posts);
  assert.deepEqual(later.owners,earlier.owners);
  assert.notEqual(later.actions[0].payer,later.actions[1].payer);
  assert.equal(later.actions[1].payer,later.actions[2].payer);
  const units=n=>BigInt(n)*10n**18n;
  const a=earlier.current,b=later.current;
  assert.equal(BigInt(a.credit)+BigInt(a.stake),units(111000));
  assert.equal(BigInt(b.walletTokens)-BigInt(a.walletTokens),units(111000));
  assert.equal(BigInt(b.credit)+BigInt(b.stake),0n);
  assert.equal(b.direct,a.direct);
  assert.equal(b.rewards,a.rewards);
  assert.equal(BigInt(a.direct),units(27600));
  assert.equal(BigInt(a.rewards),units(13400));
  assert.equal(BigInt(later.snapshots.find(x=>x.block===24).pending),units(13400));
  const stable={scope:'ISOLATED_RETURN_BY_NAME',units:'tCAW × 10^-18',stages,checks,
    originalReferenceRequired:false,originalSellerAuthorizedAfterTransfer:false,
    localPayerChanged:true,publicAcceptance:'NOT_RUN',independentOperators:false,
    trustRoot:'LOCAL_FIXTURE',authorityRestored:false,automaticResend:false,publicTransactions:0};
  return {stable,volatile};
}
