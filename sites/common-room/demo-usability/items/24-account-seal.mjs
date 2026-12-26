// Nothing in the header showed that you were signed in, and Sign out was only
// in the Journal's action bar. While signed in, the CAW seal (top right, the
// site menu) now shows your picture or initial on top of the seal, and its
// pull-down menu starts with your @name, My profile and Sign out. The seal
// keeps its size, so Language / Theme / Simple do not move, and the menu keeps
// its own behaviour (click or tap to open; click again, click outside or Esc
// to close). If there is an unsent draft, a line above Sign out says it will
// be lost. Sign out uses the existing link, so it ends this site's sign-in.
export default {
  id: 'account-seal',
  title: 'Signed in: your picture on the CAW seal, with name, profile and sign out',
  edits: [
    {
      file: 'i-social.js',
      find: "      root.innerHTML = '<p class=\"flock-message\" role=\"status\"></p>' + (edit?tabs()+profileEditor():list);",
      replace: "      root.innerHTML = '<p class=\"flock-message\" role=\"status\"></p>' + (edit?tabs()+profileEditor():list);\n      demoSeal(state.me);",
    },
    {
      file: 'i-social.js',
      find: '  function openJournal(root, path, board, topics) {',
      replace: `  function demoSeal(me) {
    const say = id => window.cawLanguage.message(id);
    const seal = document.getElementById('seal');
    const crystal = seal?.querySelector('summary .crystal');
    const nav = seal?.querySelector('nav.destinations');
    if (!crystal || !nav) return;
    seal.querySelector('.demo-me')?.remove();
    nav.querySelector('.demo-account')?.remove();
    seal.toggleAttribute('data-demo-me', !!me);
    if (!me) return;
    const face = document.createElement('span');
    face.className = 'demo-me';
    face.innerHTML = avatar(me);
    crystal.parentElement.append(face);
    const box = document.createElement('div');
    box.className = 'demo-account';
    box.innerHTML = '<span class="demo-account-name" translate="no">@' + escape(me.name) + '</span>' +
      '<a href="#journal/u/' + encodeURIComponent(me.name) + '">' + escape(say('demo.myProfile')) + '</a>' +
      '<p class="demo-account-warn" hidden>' + escape(say('demo.signOutDraft')) + '</p>' +
      '<a target="_top" class="demo-account-out" href="/signout-with-chatgpt?return_to=%2F">' + escape(say('feed.signOut')) + '</a>';
    nav.prepend(box);
    if (!seal.hasAttribute('data-demo-watch')) {
      seal.setAttribute('data-demo-watch', '');
      seal.addEventListener('toggle', () => {
        const warn = seal.querySelector('.demo-account-warn');
        if (!warn || !seal.open) return;
        const open = document.querySelector('#ink');
        warn.hidden = !((open && open.value.trim()) || document.querySelector('.photo-draft') ||
          [...drafts.values()].some(d => d.body.trim() || d.photos.length));
      });
    }
  }
  function openJournal(root, path, board, topics) {`,
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.myProfile":"My profile","demo.signOutDraft":"Signing out discards your unsent draft."'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.myProfile":"マイプロフィール","demo.signOutDraft":"ログアウトすると、書きかけの下書きは消えます。"'},
  ],
  append: [{
    file: 'reading.css',
    text: [
      // The seal's crystal has its own glint layers on top, so the picture
      // covers the whole round button and the crystal is hidden (it keeps
      // its space, so nothing in the header moves).
      'html #seal[data-demo-me] > summary{position:relative}',
      'html #seal[data-demo-me] > summary .crystal{visibility:hidden!important}',
      'html #seal > summary > .demo-me{position:absolute!important;inset:2px!important;z-index:5;display:grid;place-items:center;border-radius:50%;overflow:hidden;background:#0b1a12;box-shadow:0 0 0 2px #3ee07a;pointer-events:none}',
      '#seal .demo-me .portrait{inline-size:100%!important;block-size:100%!important;margin:0!important;border-radius:50%;object-fit:cover;display:grid;place-items:center;font:700 1.2rem system-ui,sans-serif;color:#eafff1;background:none;border:0}',
      '#seal .demo-account{display:grid;gap:.15rem;padding:.35rem .25rem .6rem;margin-block-end:.4rem;border-block-end:1px solid currentColor;border-color:color-mix(in srgb,currentColor 25%,transparent)}',
      '#seal .demo-account-name{font:700 .95rem system-ui,-apple-system,"Segoe UI",sans-serif;text-transform:none;letter-spacing:normal;padding:.2rem .5rem}',
      '#seal .demo-account-warn{margin:.2rem .5rem;font-size:.8rem;opacity:.85}',
    ].join('\n'),
  }],
};
