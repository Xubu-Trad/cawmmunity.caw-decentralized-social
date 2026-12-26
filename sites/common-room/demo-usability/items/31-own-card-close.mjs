// On your own posts page (#journal/u/<you>, where Save profile also lands),
// your profile card (picture, @name, Edit profile, about, follower counts)
// sits above the list every time. It now has a close button in its top-right
// corner, styled like the composer's close button. Once closed it stays closed
// in this tab, across Journal tabs and pages, until the next sign-in, or until
// My profile is chosen in the seal menu, which shows the card again (with
// Edit profile).
// Other people's cards are unchanged. Needs 24 (and 29 clears it on sign-in).
export default {
  id: 'own-card-close',
  title: 'Your own profile card can be closed until the next sign-in',
  edits: [
    {
      file: 'i-social.js',
      find: '      demoSeal(state.me);',
      replace: '      demoSeal(state.me);\n      demoOwnCard(root);',
    },
    {
      file: 'i-social.js',
      find: '  function openJournal(root, path, board, topics) {',
      replace: `  function demoOwnCard(root) {
    const card = [...root.querySelectorAll('.person')].find(p => p.querySelector('a[href="#journal/profile"]'));
    if (!card) return;
    let closed = false;
    try { closed = sessionStorage.getItem('caw.demo.card.v1') === 'closed'; } catch {}
    card.hidden = closed;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'lf-close demo-card-close';
    close.textContent = '×';
    close.setAttribute('aria-label', window.cawLanguage.message('demo.closeCard'));
    close.addEventListener('click', () => {
      try { sessionStorage.setItem('caw.demo.card.v1', 'closed'); } catch {}
      card.hidden = true;
      root.querySelector('.live-heading h2, .live-heading')?.setAttribute('tabindex', '-1');
      root.querySelector('.live-heading h2, .live-heading')?.focus();
    });
    card.classList.add('demo-own-card');
    card.prepend(close);
  }
  // Choosing My profile in the seal menu asks for the card, so it shows again.
  document.addEventListener('click', event => {
    if (!event.target.closest?.('#seal .demo-account a[href^="#journal/u/"]')) return;
    try { sessionStorage.removeItem('caw.demo.card.v1'); } catch {}
    // Already on that page, the link changes nothing, so show the card here.
    const card = document.querySelector('.person.demo-own-card[hidden]');
    if (card) card.hidden = false;
  }, true);
  function openJournal(root, path, board, topics) {`,
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.closeCard":"Close your profile card (until next sign-in)"'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.closeCard":"自分のプロフィールの枠を閉じる（次のログインまで）"'},
  ],
  append: [{
    file: 'reading.css',
    text: [
      '.person.demo-own-card{position:relative}',
      '.person.demo-own-card[hidden]{display:none!important}',
      '.person.demo-own-card > .demo-card-close{position:absolute;inset-block-start:.6rem;inset-inline-end:.6rem;margin:0}',
      '.person.demo-own-card > .by{padding-inline-end:3rem}',
    ].join('\n'),
  }],
};
