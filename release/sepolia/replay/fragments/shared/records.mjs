import {join} from 'node:path';
import {readdirSync} from 'node:fs';
import {readRecord} from '../../block-range/parts/capture.mjs';

// Capture only proof preimages. Extra files and fields can never become records.
export function records(dir){
  const nodes=new Set(),code=new Set();
  for(const name of readdirSync(dir)){
    if(/^code-0x[0-9a-f]{64}\.json$/.test(name)){
      code.add(readRecord(join(dir,name)));
    }else if(/^(?:proof-[0-9]{1,3}-[0-9]{1,3}|sibling-0x[0-9a-f]{64})\.json$/.test(name)){
      const row=readRecord(join(dir,name));
      for(const path of [row.accountProof,...row.storageProof.map(s=>s.proof)]){
        for(const item of path)nodes.add(item);
      }
    }
  }
  return {nodes,code};
}
