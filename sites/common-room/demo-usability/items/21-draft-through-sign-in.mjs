// A signed-out draft lived only in memory, so signing in (a full page load)
// threw it away and the panel asked people to copy it first. Now the text
// (not images) is also kept in sessionStorage for this tab only. It comes
// back if sign-in is cancelled or fails, and after sign-in it is put into the
// post box for the same page, which opens, and is then removed from storage.
// Nothing is posted by itself. "Copy draft" and the copy notice are removed.
// Direct messages (a local example) are not kept. Needs 07-guest-actions
// (English fallback for demo.* strings).
const STORE = 'caw.demo.draft.v1';
export default {
  id: 'draft-through-sign-in',
  title: 'A signed-out draft survives sign-in (text only, this tab only)',
  edits: [
    {
      file: 'i-veil.js',
      find: '  const localDrafts = new Map();',
      replace: `  let demoCarry = {};
  const localDrafts = (() => {
    let saved = {};
    try { saved = JSON.parse(sessionStorage.getItem('${STORE}') || '{}') || {}; } catch {}
    const map = new Map(Object.entries(saved).filter(([k, v]) => k.startsWith('#') && typeof v === 'string'));
    const keep = () => { try { const o = Object.fromEntries([...map].filter(([k]) => k !== 'message')); if (Object.keys(o).length) sessionStorage.setItem('${STORE}', JSON.stringify(o)); else sessionStorage.removeItem('${STORE}'); } catch {} };
    const set = map.set.bind(map), del = map.delete.bind(map);
    map.set = (k, v) => { set(k, v); keep(); return map; };
    map.delete = k => { const r = del(k); keep(); return r; };
    // A change of identity (sign-in, sign-out) still clears the drafts and
    // the stored copy. The text saved before this page loaded is held apart
    // once, so the post box of the account that just signed in can take it.
    const clear = map.clear.bind(map);
    map.clear = () => { clear(); keep(); };
    demoCarry = Object.fromEntries(map);
    return map;
  })();`,
    },
    {
      file: 'i-veil.js',
      find: "    const warning = node('p','lf-scope',dm?'lf.dmWarning':'lf.local');",
      replace: "    const warning = node('p','lf-scope',dm?'lf.dmWarning':'demo.carry');",
    },
    {
      file: 'i-veil.js',
      find: "    if (!dm) {\n      const copy=button('lf-copy','watch.copy');",
      replace: "    if (false) {\n      const copy=button('lf-copy','watch.copy');",
    },
    {
      file: 'i-veil.js',
      find: '    cancel.onclick=()=>dismiss();\n    flag();',
      replace: `    cancel.onclick=()=>dismiss();
    const carried = demoCarry[location.hash];
    if (carried && !input.value) {
      input.value = carried;
      demoCarry = {};
      localDrafts.delete(location.hash);
      input.dispatchEvent(new Event('input', {bubbles: true}));
      setTimeout(() => { if (!active && expand.isConnected) expand.click(); }, 0);
    }
    flag();`,
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.carry":"This draft stays only in this tab. After you sign in, it goes into the post box."'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.carry":"下書きはこのタブの中だけに残ります。ログインすると投稿欄に入ります。"'},
  ],
};
