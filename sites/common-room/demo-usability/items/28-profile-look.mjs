// The profile editor is where people look for "my page", and the tester looked
// there for a way to change the big banner. That banner comes from the theme,
// which is only stored in this browser and seen by nobody else, so it must not
// sit next to the public picture. Below the profile editor there is now a
// separate box, "How the site looks for you (only you see this)", showing the
// current theme with buttons that open the existing Theme dialog, or its
// "Create a theme" part (custom banner image). It uses the same settings as
// Theme in the header, so a change in either shows in both, takes effect at
// once and has nothing to do with Save profile.
export default {
  id: 'profile-look',
  title: 'Profile page: a separate "only you see this" box for the theme',
  edits: [
    {
      file: 'i-social.js',
      find: "<button data-act=\"erase\" data-msg=\"profile.erase\"></button></details>` : ''}</section>`;",
      replace: "<button data-act=\"erase\" data-msg=\"profile.erase\"></button></details>` : ''}</section>` + (p ? `<section class=\"demo-look\" aria-labelledby=\"demo-look-title\"><h2 id=\"demo-look-title\">${L('demo.lookTitle')}</h2><p class=\"reader-note\">${L('demo.lookNote')}</p><p class=\"demo-look-now\">${L('demo.lookNow')} <strong class=\"demo-look-name\" translate=\"no\"></strong></p><div class=\"demo-look-buttons\"><button type=\"button\" data-demo-look=\"choose\">${L('demo.lookChoose')}</button><button type=\"button\" data-demo-look=\"create\">${L('demo.lookCreate')}</button></div></section>` : '');",
    },
    {
      file: 'i-social.js',
      find: '  function openJournal(root, path, board, topics) {',
      replace: `  const demoLookName = () => {
    const label = document.getElementById('theme-toggle')?.getAttribute('aria-label') || '';
    const name = (label.match(/[「“"](.+?)[」”"]/) || [])[1] || '';
    for (const el of document.querySelectorAll('.demo-look-name')) el.textContent = name;
  };
  document.addEventListener('caw:theme', () => setTimeout(demoLookName, 0));
  new MutationObserver(() => { if (document.querySelector('.demo-look-name:empty')) demoLookName(); })
    .observe(document.documentElement, {childList: true, subtree: true});
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-demo-look]');
    if (!button) return;
    document.getElementById('theme-toggle')?.click();
    if (button.dataset.demoLook !== 'create') return;
    setTimeout(() => {
      const make = [...document.querySelectorAll('dialog.theme-picker[open] details')].find(d => d.querySelector('.r-add-art'));
      if (!make) return;
      make.open = true;
      make.scrollIntoView({block: 'start'});
      make.querySelector('summary')?.focus();
    }, 80);
  });
  function openJournal(root, path, board, topics) {`,
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.lookTitle":"How the site looks for you","demo.lookNote":"Only you see this. It is kept in this browser, changes at once, and is separate from Save profile.","demo.lookNow":"Current theme:","demo.lookChoose":"Choose a theme","demo.lookCreate":"Create a theme (banner image, colours)"'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.lookTitle":"自分の画面の見た目","demo.lookNote":"自分にだけ見えます。このブラウザに保存され、選ぶとすぐ変わります。「プロフィールを保存」とは別です。","demo.lookNow":"今のテーマ：","demo.lookChoose":"テーマを選ぶ","demo.lookCreate":"テーマを作る（背景画像・色）"'},
  ],
  append: [{
    file: 'reading.css',
    text: [
      '.demo-look{margin-block:1.5rem;padding:1rem 1.1rem;border:1px dashed color-mix(in srgb,currentColor 40%,transparent);border-radius:12px;display:grid;gap:.6rem}',
      '.demo-look h2{margin:0;font-size:1.05rem}',
      '.demo-look p{margin:0}',
      '.demo-look-buttons{display:flex;flex-wrap:wrap;gap:.5rem}',
      '.demo-look-buttons button{min-block-size:2.5rem}',
    ].join('\n'),
  }],
};
