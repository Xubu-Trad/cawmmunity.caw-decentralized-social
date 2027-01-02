// The execution observation was published before the interrupted lookup.
// This later test checks a link under that supplied hash, never initial trust.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {networkInterfaces} from 'node:os';
import {readHeader} from '../../beacon/header.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {decode} from '../../independent/anchor.mjs';
import {hash,stamp} from './collect.mjs';
import {chain,uint} from './common-window.mjs';
import {readPoint} from './outside-return.mjs';
import {executionParents} from './first-use.mjs';
import {reopenWindow} from './common-reader.mjs';
import {original,readSaved} from './first-evidence/replay.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(x=>x.internal));
export async function historicalLink(sample){
  offline();
  const saved=original(),e=readSaved('execution');
  const b=verifySepoliaHeader(e.block,{now:e.end,maxAgeSeconds:1785,maxFutureSeconds:0});
  assert.deepEqual({height:b.number,hash:b.hash},saved.later);
  const {began,end,reports}=sample;
  assert(sample.scope==='POST_CUTOFF_EXECUTION_PATHS_ONLY'&&sample.chain===chain&&
    uint(began)&&uint(end)&&began-15>saved.cutoff&&end>=began&&end-began<=90);
  assert.deepEqual(reports.map(p=>p.label),['publicnode','lodestar']);
  const verified=[];
  for(const {proof,headers} of reports){
    // Geth has no claimed beacon root, label, selected slot or committee.
    const rows=executionParents(saved.later,e.block,proof);
    assert.deepEqual(rows[1],saved.first);
    const reference={finalizedSlot:saved.returnSlot,executionHash:b.hash,stateRoot:b.stateRoot};
    const js=await reopenWindow(reference,proof,saved.first);
    assert.deepEqual(js,rows);
    assert.equal(headers.length,4);
    const positions=headers.map((value,i)=>{
      const actual=readHeader(value);
      assert.equal(actual.root,rows[i].root);
      // Record a gap without treating that root as occupying the missing slot.
      assert(actual.slot<=rows[i].slot&&rows[i].slot-actual.slot<=1);
      if(i===1)assert.equal(actual.slot,saved.first.slot,'requested slot was absent');
      return {lookup:rows[i].slot,occupied:actual.slot,root:actual.root,childTime:stamp(rows[i].slot+1)};
    });
    verified.push(positions);
  }
  assert.deepEqual(verified[0],verified[1]);
  assert.deepEqual(verified[0].map(row=>row.lookup-row.occupied),[0,0,0,1]);
  offline();
  return {scope:'HISTORICAL_LINK_ONLY',originalOutcome:saved.originalOutcome,
    first:saved.first,later:saved.later,positions:verified[0],allPositionsOccupied:false,
    originalFailureCauseKnown:false,signatureCheckedHere:false,
    originalCompleted:false,independentCustody:false,externalConfirmations:0,
    initialTrustEstablished:false,timestampAuthenticated:false,releaseEnabled:false};
}

export function historicalMaterial(){
  const b=readPoint(fileURLToPath(new URL('./first-evidence/historical.json',import.meta.url)));
  assert.equal(hash(b),'ae5fdbde12b956cb36a02fb73c6a8c517906d1b85847276c9ee20c422303a887');
  return decode(b);
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(await historicalLink(historicalMaterial())));
  }catch{
    console.error('INCOMPLETE. No historical execution comparison.');
    process.exitCode=2;
  }
}
