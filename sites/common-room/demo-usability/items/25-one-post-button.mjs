// Signed out, a list showed two ways in: "Draft a post" next to the heading
// and "Sign in to post +" under the search box. Now there is one button,
// "Post", in the same place as the signed-in post button. It opens the draft
// panel, and "Sign in to post" (notice, then sign-in) sits under the draft as
// before. The separate "Sign in to post" in the list is hidden wherever the
// Post button is shown; pages without it (a profile) keep it. Signed-out
// Like / reCAW (20-guest-to-notice) now open the draft panel's notice when
// there is a Post button. The signed-in button also says "Post".
// Needs 19 and 20.
export default {
  id: 'one-post-button',
  title: 'One Post button in the list, signed out and signed in',
  edits: [
    {
      file: 'i-veil.js',
      find: "opener('lf-pen launch-ink',reply?'lf.reply':'lf.draft')",
      replace: "opener('lf-pen launch-ink',reply?'lf.reply':'demo.post')",
    },
    {
      file: 'i-veil.js',
      find: "opener('lf-expand-desk launch-ink',reply?'lf.respond':'watch.create')",
      replace: "opener('lf-expand-desk launch-ink',reply?'lf.respond':'demo.post')",
    },
    {
      file: 'i-social.js',
      find: "const d=document.querySelector('.reader:not([hidden]) details.lf-sign');if(!d)return;e.preventDefault();d.open=true;d.scrollIntoView({block:'center'});d.querySelector('summary')?.focus({preventScroll:true});",
      replace: "const pen=document.querySelector('.reader:not([hidden]) .compose-slot .lf-pen');const show=d=>{d.open=true;d.scrollIntoView({block:'center'});d.querySelector('summary')?.focus({preventScroll:true});};if(pen){e.preventDefault();pen.click();setTimeout(()=>{const g=document.querySelector('dialog[open] details.lf-sign');if(g)show(g);},60);return;}const d=document.querySelector('.reader:not([hidden]) details.lf-sign');if(!d)return;e.preventDefault();show(d);",
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.post":"Post"'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.post":"投稿する"'},
  ],
  append: [{
    file: 'reading.css',
    text: '#main .live-grid:has(.compose-slot .lf-pen) .reading-column > .guest > details.lf-sign,#main .live-grid:has(.compose-slot .lf-pen) .reading-column details.lf-sign:not(dialog details){display:none!important}\n#main .reader .reading-column > .leaf-search{margin-block-end:.8rem!important}',
  }],
};
