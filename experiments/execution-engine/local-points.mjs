// Separate assembly for the source and observer. The observer computes
// its own headers and program proofs with a fresh local execution. It has
// no interface for reading the source archive, receipts, or account query.
import {randomBytes} from 'node:crypto';
import {need} from '../../release/sepolia/replay/block-range/state/trie.mjs';
import {observe,compare} from '../../release/sepolia/replay/block-range/logbook/watch-core.mjs';
import {collectRange} from '../../release/sepolia/replay/block-range/logbook/acquire.mjs';
import {anchor,walk,limits,encode} from '../../release/sepolia/replay/block-range/logbook/range-reader.mjs';
import {recoverRange,rangeAtStops} from '../../release/sepolia/replay/block-range/logbook/recover.mjs';
import {storedWindow} from '../../release/sepolia/replay/block-range/logbook/stored-source.mjs';
import {firstHeight,lastHeight} from './local-choices.mjs';

export async function witnessPoint({opts,rpc},prior=null){
  const {parent,roles,end,tip,earlier}=opts;
  need(prior===null?end===firstHeight:
    end===lastHeight&&prior.settings.end===firstHeight&&'0x'+prior.tip===earlier,'first stop required');
  const settings=limits(String(end),parent,roles);
  const value=await observe({settings,tip:tip.slice(2),round:randomBytes(32).toString('hex')},prior,
    async(method,params)=>{
      need(method==='eth_chainId'||method==='eth_getBlockByNumber'||
        method==='eth_getProof'&&params[1].length===0,'observer reads headers and programs only');
      return rpc(method,params);
    });
  compare(value,prior);
  return value;
}

async function readAll(state,rpc){
  const rows=[];
  for(let round=0;round<=2;round++){
    const current=walk(state,rows);
    if(current.complete)return Buffer.concat(rows.map(encode));
    need(round<2&&current.stage===round+1,'extra storage read');
    for(const {method,params} of current.ask)rows.push(await rpc(method,params));
  }
  throw Error('incomplete proof');
}

// The operator cannot select a name, choose a favorable subset of
// transfers, or replace the earlier state with a final balance.
export async function prepareSource({opts,rpc}){
  const {parent,roles,first,earlier,end,tip}=opts;
  need(first===firstHeight&&end===lastHeight,'two complete stages');
  const settings=limits(String(end),parent,roles);
  const {files,report}=await collectRange([rpc],{...settings,tip});
  const pins=anchor(settings,files[0],files[2]);
  const history=recoverRange(files,pins);
  const changes=history.changes.filter(c=>c.funded&&c.writerAtPriorEpoch);
  need(history.headers[first][0]===earlier&&pins.tip===tip&&report.failed===1&&
    report.names===2&&report.posts===4&&changes.length===3,'different history');
  const heights=[...new Set(changes.flatMap(c=>[c.height-1,c.height]).concat(end))].sort((a,b)=>a-b);
  need(heights.length===7&&first===heights[0],'handoff height');
  const {views}=rangeAtStops(files,pins,heights);
  const extra=new Map();
  for(const height of heights.slice(0,-1)){
    const view=views.get(height);
    const state={...history,end:height,tip:view.head,headers:history.headers.slice(0,height),
      views:new Map([[height,view]])};
    extra.set(height,await readAll(state,rpc));
  }
  const ordinary=[encode(await rpc('eth_chainId',[])),...files,await readAll(history,rpc)];
  // Retain only the records after checking a full independent read from
  // those records. Nothing here opens a port or returns a live callback.
  const {summary}=await storedWindow(opts,ordinary,extra);
  return {ordinary,extra,summary};
}
