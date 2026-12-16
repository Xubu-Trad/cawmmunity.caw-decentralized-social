import assert from 'node:assert/strict';

// Check the strings before embedding them in the existing, local-only switcher.
// Only data in these files. No interpreted HTML, remote translations or callbacks.
const values = s => [...s.matchAll(/\{[A-Za-z]\w*\}/g)].map(m=>m[0]).sort();
const ids = s => [...s.matchAll(/https:\/\/[^\s]+|\d+/g)].map(m=>m[0]).sort();
const plain = s => s.replace(/\{[A-Za-z]\w*\}/g,'');

export function installDrafts(script, messages, asset) {
  const declared = JSON.parse(/const languageNames=(.+);\n/.exec(script)[1]);
  const codes = declared.map(row=>row[0]);
  assert.equal(new Set(codes).size,29);
  assert.deepEqual(declared.filter(row=>row[3]==='rtl').map(row=>row[0]).sort(),['ar','fa','he','ur']);
  const keys = Object.keys(messages.en).sort();
  assert.equal(keys.length,707);
  for (const code of codes) {
    assert(/^[a-z]{2,3}(-Han[st])?$/.test(code));
    if (Object.hasOwn(messages,code)) continue;
    const raw = asset('drafts/'+code+'.json');
    const catalog = JSON.parse(raw);
    assert.deepEqual(Object.keys(catalog).sort(),keys,code);
    for (const key of keys) {
      const pair=code+' · '+key;
      const t = catalog[key], en = messages.en[key];
      assert(typeof t==='string' && t.trim() && t.length<8192,pair);
      assert(!/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069<>{}]/.test(plain(t)),pair);
      assert.deepEqual(values(t),values(en),pair);
      // Protocol constants, URLs and example quantities must survive translation.
      // Some languages express "four", "a minute", and "zero" with digits.
      const allowed = {'error.four':'4','error.limit':'1','globe.accountWhy':'0'};
      let normalized = plain(t);
      if (key==='theme.tooBig' && ['ko','zh-Hans','zh-Hant'].includes(code)) {
        normalized=normalized.replace(/3,?200\s*(?:万像素|萬像素|만 화소)/,'32');
      }
      if (Object.hasOwn(allowed,key) && ids(normalized).join(',')===allowed[key]) continue;
      assert.deepEqual(ids(normalized),ids(plain(en)),pair);
    }
    messages[code] = catalog;
  }
  assert.deepEqual(Object.keys(messages).sort(),[...codes].sort());
  // Accept only a literal installed language. Keep the rest of the fragment intact.
  const old='(en|ja|es|fa)';
  assert.equal(script.split(old).length,2);
  // Compact the control only. Keep the full native name in the dialog and for assistive technology.
  assert(script.includes('el.textContent=labels.get(current)[1];'));
  return script.replace(old,'('+codes.join('|')+')')
    .replace('el.textContent=labels.get(current)[1];',
      "el.textContent=({id:'Indonesia',ms:'Melayu'})[current] || labels.get(current)[1];")
    .replace("ui.message('nav.lang')+' · '+el.textContent","ui.message('nav.lang')+' · '+labels.get(current)[1]");
}
