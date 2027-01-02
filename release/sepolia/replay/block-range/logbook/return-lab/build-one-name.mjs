// Rebuild the PUBLIC, invented input only. The reader never imports this
// generator. The separate constants in one-name.mjs are test vectors.
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {successive} from '../photo-example.mjs';
import {bytes,digest,encode} from '../range-reader.mjs';
import {observation,prepare} from '../transfer-boundaries.mjs';

function point({settings,held,round,reference}){
  const [,headers,,programs]=held;
  const tip=JSON.parse(headers.toString().trim().split('\n').at(-1)).hash.slice(2);
  const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
  return {settings,reference,round,tip,headers,programs,seal};
}
export function invented(branch='a'){
  assert.ok(['a','b'].includes(branch));
  const earlier=[11,12,15,16].map(n=>successive(n,n<16?'a':branch));
  const end=successive(17,branch);
  const card=observation(point(earlier[0]),point(end));
  const original=end.seal, ordinary=end.held;
  const reader=prepare({card,original,ordinary,outside:bytes(card),retained:bytes(original)});
  assert.deepEqual(reader.required,[11,12,15,16]);
  const proofs=new Map(reader.required.map((h,i)=>[h,earlier[i].held[4]]));
  const inventory=reader.inventory(proofs);
  // Use strings without parsing or reserializing the original RPC bytes.
  const files=[card,original,inventory,...ordinary,...proofs.values()];
  const text=files.map(b=>b.toString('utf8'));
  files.forEach((b,i)=>assert.ok(b.equals(Buffer.from(text[i]))));
  return encode(text);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  assert.equal(process.argv.length,2);
  writeFileSync(new URL('one-name.json.gz',import.meta.url),
    gzipSync(invented(),{level:9}),{flag:'wx'});
}
