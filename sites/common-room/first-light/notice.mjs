// Reproduce the exact later release notice over the pinned 17.3 source.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
export const hash=b=>createHash('sha256').update(b).digest('hex');
const text=JSON.parse(readFileSync(new URL('./december27.json',import.meta.url)));
const keys=['gate.recovery27','gate.exercise27','gate.roadmap27'];
const link='https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/';
const published={
  codes:{'index.html':'091d195dec26522238dcc88fb1b9f17180906e6fa488b5762da5ee0b936784d3',
    'tech.html':'9851689c6af7b5c4bd16b6414b1ced92432005582fc23223cfb928854e9c8fe6'},
  tech:{'index.html':'d894876a085695355a73a30ac77c0ae555aa714694d84d67b647f6d0776e70b1',
    'codes.html':'be967350d0cf52defff3a32591389e41990f49a47c9d7721b31e89a53e7f8ad3'}
};
for(const row of Object.values(published))
  row['i18n.js']='ded6ba227b57f34f1eeb3ad8443e2ab3578854d7e740410d954a131f0e974c87';

export function withNotice(zone,file,bytes,expected) {
  const later=published[zone][file],before=hash(bytes);
  if(later && before===later) return bytes;
  assert.equal(before,expected,zone+'/'+file);
  if(!later)return bytes;
  const s=bytes.toString();
  let result;
  if(file==='i18n.js'){
    const row=s.split('\n')[2],body=row.slice(row.indexOf('{'),-1);
    const messages=JSON.parse(body);
    assert.equal(Object.keys(messages).length,29);
    assert.deepEqual(Object.keys(messages).sort(),Object.keys(text).sort());
    for(const [id,dict] of Object.entries(messages)){
      assert.equal(text[id].length,3);
      keys.forEach((key,i)=>{
        assert(!Object.hasOwn(dict,key));
        const v=text[id][i];
        assert(typeof v==='string'&&v.trim()&&!/[<>&{}\x00-\x1f\ufffd]/u.test(v));
        dict[key]=v;
      });
    }
    result=s.replace(body,()=>JSON.stringify(messages));
  }else{
    const notice='    <time class="gate-context" datetime="2026-12-27" dir="ltr" translate="no">2026-12-27</time>\n'+
      '    <p data-msg="gate.recovery27">'+text.en[0]+'</p>';
    const links='<a data-msg="gate.exercise27" href="'+link+'issues/103">'+text.en[1]+'</a>\n      '+
      '<a data-msg="gate.roadmap27" href="'+link+'blob/main/docs/ROADMAP.md">'+text.en[2]+'</a>';
    result=s.replace(/^    <div class="stamp".+Reading 17\.3 .+<\/div>$/m,line=>line+'\n'+notice)
      .replace('<a data-msg="gate.gallery"',m=>links+'\n      '+m);
  }
  assert.equal(hash(result),later,'Reproduce the current recovery notice in '+file);
  return Buffer.from(result);
}
