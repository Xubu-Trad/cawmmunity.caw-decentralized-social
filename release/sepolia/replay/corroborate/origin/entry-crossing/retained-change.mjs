// Two later downloads are represented by previously archived bytes, one
// additional full committee step and the new tip plus its signed update.
// No request, trust choice or clock reading occurs during reconstruction.
import assert from 'node:assert/strict';
import {encode,hash} from '../collect.mjs';
import {readPoint} from '../outside-return.mjs';
import {reopen} from '../crossing/replay.mjs';

export const receipts=Object.freeze([
  "15",
  "11840320",
  "0x199adaecfb34c93cdb2dd1be2f07166cdc7e1395be0b7df13a13212ea57a4ca1",
  "11840384",
  "0x64272bad7a53d0f4c8389cd60d1b95e52341de9f1fe4ca8b888b4f648bff5305",
  "0x6c132d9c5f347e911df11205c9f128a7b7db2f872ec0f878d4ee5e27fe82e7b7",
  "1797824934",
  "11894784",
  "0x73e512af1a4c2d914a122540fedaf45c41a7faf2013407329dcfdeb8e7853e90",
  "1798471830",
  "0x603c9be0fabd4b4561e0a1c7e95fc55f7cd5a33f9cc2bbbe3a32b01075acf154",
  "12424282",
  "02de8243585648219fb840763375dfe5ddcc2d99a65e8aa35f102c51d03d24ac",
  "1798470246",
  "9ed43d2a77eaaa856f473a8d3cdda102866f3feaacb31d56e8f0ef1fae7e4f74",
  "f35c1ecf64944996e3cec435892b86b19ad77eab7c0fe7f3f646c0dad4fffa55"
]);
const load=f=>readPoint(new URL(f+'.json',import.meta.url));

export function collected(){
  const [first,bootstrap,transition,later]=['before','bootstrap','advance','after'].map(load);
  const pair=JSON.parse(load('packet'));
  const [lastA,lastB]=reopen().slice(-2).map(b=>JSON.parse(b));
  const advance=JSON.parse(transition).step;
  const execution=JSON.parse(later).execution;
  const order=({version,data})=>({version,data});
  function assemble(past,index,step,tip,update,block){
    const {selection,times}=pair;
    const [began,observed,end]=times[index];
    const bytes=encode({...past,selection,began,observed,end,
      steps:[...past.steps,step],tip,update,execution:block});
    assert.equal(hash(bytes),receipts[14+index],'different later download');
    return bytes;
  }
  // Same execution header, different wire order. Preserve both encodings.
  // The equality check ignores property order. The two pinned file hashes do not.
  assert.deepEqual(pair.publicNodeExecution,execution);
  const firstSource=assemble(lastA,0,order(advance),order(pair.tip),order(pair.update),pair.publicNodeExecution);
  const secondSource=assemble(lastB,1,advance,pair.tip,pair.update,execution);
  return [first,bootstrap,transition,later,firstSource,secondSource];
}
