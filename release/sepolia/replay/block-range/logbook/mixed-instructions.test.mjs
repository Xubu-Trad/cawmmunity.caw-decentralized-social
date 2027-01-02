// The copy button must never pair a read-only check with an opening.
// Parse the guide as text. No shell commands, files from holders or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const guide=readFileSync(new URL('MIXED.md',import.meta.url),'utf8').replaceAll('\r','');
const section=guide.split('### Before disclosing an opening\n')[1].split('\n## ')[0];
const fences=[...section.matchAll(/^~~~bash\n([\s\S]*?)\n~~~$/gm)];
test('one command per copyable step in the proposed mixed procedure',()=>{
  assert.deepEqual(fences.map(m=>m[1]),[
    'holder hold "$CHALLENGE_LOG" "$CHALLENGE_PIN" < "$LOCAL_REQUEST"',
    'holder check-freeze "$FROZEN_LOG" "$FREEZE_PIN" "$SEPARATE_PIN"',
    'holder open-checked "$FROZEN_LOG" "$FREEZE_PIN" "$SEPARATE_PIN"',
    'holder check "$COMPARE_LOG" "$COMPARE_PIN"'
  ]);
  assert.equal((guide.match(/^holder open-checked /gm)||[]).length,1);
});
test('the human stop is visible before the closed disclosure instructions',()=>{
  const gap=section.slice(fences[1].index+fences[1][0].length,fences[2].index);
  const [stop,consent]=gap.split('<details>');
  assert.match(stop,/\*\*STOP\. Both holders must independently check and privately confirm/);
  assert.match(stop,/software cannot tell/);
  assert.match(stop,/Never switch/);
  assert.match(consent,/writes an opening/);
  assert(!consent.includes('</details>'));
  assert(!/<details\s+open/.test(section));
});
