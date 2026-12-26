// The profile picture row showed the browser's own file control ("Choose File
// / No file chosen"), with "Remove picture" after it even when there was no
// picture. Now it is a "Choose image" button with "Remove picture" right
// beside it, shown only when there is a picture (saved or just chosen). A
// chosen picture appears in the round preview at once with a dashed ring and a
// line saying it is published only after Save; removing says the same. The
// file input stays a real input (visually hidden, focusable), so keyboard and
// screen readers use it as before.
export default {
  id: 'portrait-picker',
  title: 'Profile picture: Choose image and Remove side by side, preview before saving',
  edits: [
    {
      file: 'i-social.js',
      find: `        <div class="portrait-row"><div id="portrait-preview">\${avatar(p)}</div>
          <label>\${L('profile.picture')}<input type="file" id="portrait-file" accept="image/jpeg,image/png,image/webp"></label>
          <button type="button" data-act="clear" data-msg="profile.clear"></button></div>`,
      replace: `        <div class="portrait-row"><div id="portrait-preview">\${avatar(p)}</div>
          <div class="demo-portrait" role="group" aria-labelledby="demo-portrait-title">
          <span id="demo-portrait-title" class="demo-portrait-title">\${L('profile.picture')}</span>
          <div class="demo-portrait-buttons"><label class="demo-portrait-pick"><input type="file" id="portrait-file" accept="image/jpeg,image/png,image/webp"><span>\${L('demo.pickImage')}</span></label>
          <button type="button" data-act="clear" data-msg="profile.clear"\${p?.picture?'':' hidden'}></button></div>
          <p class="demo-portrait-note" role="status"></p></div></div>`,
    },
    {
      file: 'i-social.js',
      find: "          message('profile.ready');",
      replace: `          message('profile.ready');
          root.querySelector('[data-act=clear]').hidden = false;
          root.querySelector('#portrait-preview').classList.add('demo-unsaved');
          // The status line at the top already announces this; do not say it twice.
          root.querySelector('.demo-portrait-note').setAttribute('aria-hidden', 'true');
          root.querySelector('.demo-portrait-note').textContent = window.cawLanguage.message('profile.ready');`,
    },
    {
      file: 'i-social.js',
      find: `        root.querySelector('#portrait-preview').innerHTML = avatar(null);
        root.querySelector('#portrait-file').value = '';`,
      replace: `        root.querySelector('#portrait-preview').innerHTML = avatar(state.me ? {name: state.me.name} : null);
        root.querySelector('#portrait-file').value = '';
        const had = !!state.me?.picture;
        root.querySelector('#portrait-preview').classList.toggle('demo-unsaved', had);
        root.querySelector('.demo-portrait-note').removeAttribute('aria-hidden');
        root.querySelector('.demo-portrait-note').textContent = had ? window.cawLanguage.message('demo.portraitRemoved') : '';
        if (!had) portrait = null;
        root.querySelector('[data-act=clear]').hidden = true;
        root.querySelector('#portrait-file').focus();`,
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.pickImage":"Choose image","demo.portraitRemoved":"Save your profile to remove the picture."'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.pickImage":"画像を選ぶ","demo.portraitRemoved":"プロフィールを保存すると画像が外れます。"'},
  ],
  append: [{
    file: 'reading.css',
    text: [
      '.portrait-row:has(.demo-portrait){display:flex;align-items:center;gap:1rem;flex-wrap:wrap}',
      '.demo-portrait{display:grid;gap:.45rem;min-inline-size:0}',
      '.demo-portrait-title{font-weight:700}',
      '.demo-portrait-buttons{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center}',
      '.demo-portrait-pick{position:relative;display:inline-flex!important;align-items:center;min-block-size:2.5rem;padding:.4rem 1rem;border-radius:999px;border:1px solid currentColor;cursor:pointer;font-weight:700}',
      '.demo-portrait-pick input{position:absolute;inset:0;inline-size:100%;block-size:100%;opacity:0;cursor:pointer;margin:0}',
      '.demo-portrait-pick:focus-within{outline:2px solid #3ee07a;outline-offset:2px}',
      '.demo-portrait-buttons [data-act=clear]{min-block-size:2.5rem;border-radius:999px!important;padding-inline:1rem!important}',
      '.demo-portrait-buttons [data-act=clear][hidden]{display:none!important}',
      '.demo-portrait-note{margin:0;font-size:.85rem;opacity:.85}',
      '.demo-portrait-note:empty{display:none}',
      '#portrait-preview.demo-unsaved .portrait{outline:2px dashed #3ee07a;outline-offset:3px}',
    ].join('\n'),
  }],
};
