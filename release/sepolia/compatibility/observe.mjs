// Advisory, unsigned public headers only. Network observations cannot promote the pilot.
import {publicReader} from '../pilot/funding.mjs';
import {genesis} from '../pilot/plan.mjs';
import {verifySepoliaHeader} from '../observer/headers.mjs';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const clock=()=>Math.floor(Date.now()/1000);
const providers=['publicnode','panda','tenderly'];
export function usable(header,observedAt){
  const view=verifySepoliaHeader(header,{now:observedAt,maxAgeSeconds:2400,maxFutureSeconds:0});
  assert.equal(view.profile,'amsterdam-23','fork profile');
  assert.equal(BigInt(header.difficulty),0n);
  assert.equal(BigInt(header.slotNumber),BigInt((view.timestamp-1655733600)/12));
  return {block:view.number,hash:view.hash,timestamp:view.timestamp,slot:Number(header.slotNumber),
    gasLimit:Number(header.gasLimit),gasUsed:Number(header.gasUsed),baseFeeWei:BigInt(header.baseFeePerGas).toString()};
}
export async function observations(reader=publicReader,now=clock){
  const attempt=async (id,tag,expected)=>{
    let step='network';
    try{
      const read=reader(id);
      assert.equal(await read('eth_chainId',[]),'0xaa36a7');
      step='genesis';
      const start=await read('eth_getBlockByNumber',['0x0',false]);
      assert.equal(start.number,'0x0');
      assert.equal(start.hash,genesis);
      step='header';
      const raw=await read('eth_getBlockByNumber',[tag,false]);
      const observedAt=now();
      const {transactions,withdrawals,uncles,totalDifficulty,size,...header}=raw;
      step='profile/age/RLP';
      const summary=usable(header,observedAt);
      if(expected){
        step='same-height cross-check';
        assert.equal(summary.block,expected.block);
        assert.equal(summary.hash,expected.hash);
      }
      return {id,observedAt,tag,summary,header};
    } catch(e) {
      return {id,tag,step,unavailable:true,reason:e.rateLimited?'RATE_LIMIT':e.code?.startsWith?.('SEPOLIA_HEADER_')?e.code:'UNAVAILABLE_OR_MISMATCH'};
    }
  };
  const initial=await Promise.all(providers.map(id=>attempt(id,'finalized')));
  const rows=initial.filter(r=>!r.unavailable);
  const common=rows.map(r=>r.summary).sort((a,b)=>a.block-b.block)[0];
  const aligned=common?await Promise.all(rows.map(r=>attempt(r.id,'0x'+common.block.toString(16),common))):[];
  const complete=aligned.length===providers.length&&aligned.every(r=>!r.unavailable);
  return {schema:'public-header-sample/1',chainId:11155111,genesis,
    result:complete?'PASS_WITHIN_SCOPE':'INCOMPLETE',scope:'ADVISORY_FORK_AND_CAPACITY_ONLY',
    initial,aligned,authenticatedFinality:false,independentOperators:false,
    authorizesDeployment:false,approvedWei:'0'};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,2);
  const record=await observations();
  console.log(JSON.stringify(record,null,2));
  if(record.result!=='PASS_WITHIN_SCOPE')process.exitCode=2;
}
