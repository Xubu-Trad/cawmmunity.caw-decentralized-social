// Signed out, the CAW seal (top right) only opened the site menu. Its menu now
// starts with a green "Sign in" button in the same place where @name, My
// profile and Sign out appear when signed in. It does not sign in directly:
// it goes to the Journal's post panel and opens the notice that ChatGPT may
// share a name and email and that a handle is not anonymous, the same notice
// that Like / reCAW open. Works from any page of the site (it moves to the
// Journal first). The site menu stays below. Needs 24-account-seal.
export default {
  id: 'seal-sign-in',
  title: 'Signed out: Sign in button at the top of the seal menu',
  edits: [
    {
      file: 'i-social.js',
      find: "    if (!me) return;\n    const face = document.createElement('span');",
      replace: `    if (!me) {
      const box = document.createElement('div');
      box.className = 'demo-account demo-account-guest';
      box.innerHTML = '<a class="demo-account-in" href="#journal">' + escape(say('demo.signIn')) + '</a>';
      nav.prepend(box);
      return;
    }
    const face = document.createElement('span');`,
    },
    {
      file: 'i-social.js',
      find: '  function openJournal(root, path, board, topics) {',
      replace: `  setTimeout(() => {
    try { if (!document.querySelector('#seal .demo-account')) demoSeal(null); } catch {}
  }, 0);
  document.addEventListener('click', event => {
    const link = event.target.closest?.('#seal .demo-account-in');
    if (!link) return;
    event.preventDefault();
    const seal = document.getElementById('seal');
    if (seal) seal.open = false;
    const showNotice = () => {
      const pen = document.querySelector('#main .compose-slot .lf-pen');
      if (!pen) return false;
      pen.click();
      setTimeout(() => {
        const sign = document.querySelector('dialog[open] details.lf-sign');
        if (!sign) return;
        sign.open = true;
        sign.scrollIntoView({block: 'center'});
        sign.querySelector('summary')?.focus();
      }, 60);
      return true;
    };
    if (location.hash.startsWith('#journal') && !location.hash.startsWith('#journal/') && showNotice()) return;
    location.hash = '#journal';
    let tries = 0;
    const wait = setInterval(() => {
      if (showNotice() || ++tries > 40) clearInterval(wait);
    }, 100);
  });
  function openJournal(root, path, board, topics) {`,
    },
    {file: 'i18n.js', find: '"demo.myProfile":"My profile"', replace: '"demo.myProfile":"My profile","demo.signIn":"Sign in"'},
    {file: 'i18n.js', find: '"demo.myProfile":"マイプロフィール"', replace: '"demo.myProfile":"マイプロフィール","demo.signIn":"ログイン"'},
  ],
  append: [{
    file: 'reading.css',
    text: [
      'html #seal .demo-account-guest{padding-block:.5rem .7rem}',
      'html #seal a.demo-account-in{justify-self:start;display:inline-flex!important;align-items:center;min-block-size:2.5rem;padding:.45rem 1.3rem!important;border-radius:999px!important;background:#3ee07a!important;color:#04130a!important;font:700 .95rem system-ui,-apple-system,"Segoe UI",sans-serif!important;text-transform:none!important;letter-spacing:normal!important;text-decoration:none!important;border:0!important}',
      'html #seal a.demo-account-in:hover{background:#6af09a!important}',
      'html #seal a.demo-account-in:focus-visible{outline:2px solid #eafff1;outline-offset:2px}',
    ].join('\n'),
  }],
};
