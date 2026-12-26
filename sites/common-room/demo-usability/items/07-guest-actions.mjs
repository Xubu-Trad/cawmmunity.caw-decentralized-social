// Signed out (or signed in without a profile), Like and reCAW were plain text
// that looked like buttons and did nothing when pressed. Make them links to
// the sign-in (or profile) step and say why. English and Japanese strings only.
export default {
  id: 'guest-actions',
  title: 'Like / reCAW explain that sign-in is needed when signed out',
  edits: [
    {
      file: 'i-social.js',
      find: ": '<span class=\"ink-numbers\"><span>'+L('feed.like')+' '+count(p.likes)+'</span><span>'+L('feed.share')+' '+count(p.shares)+'</span></span>'}",
      replace: ": (()=>{const key=state.signedIn?'demo.needProfile':'demo.needSignIn',to=state.signedIn?'#journal/profile':'/signin-with-chatgpt?return_to='+destination(),why=escape(say(key)),go=state.signedIn?'':' target=\"_top\"';return '<span class=\"ink-numbers\"><a class=\"ink-guest\"'+go+' href=\"'+to+'\" title=\"'+why+'\">'+L('feed.like')+' '+count(p.likes)+'</a><a class=\"ink-guest\"'+go+' href=\"'+to+'\" title=\"'+why+'\">'+L('feed.share')+' '+count(p.shares)+'</a></span><small class=\"ink-guest-hint\">🔒 '+L(key)+'</small>';})()}",
    },
    {file: 'i18n.js', find: '"lf.signPrompt":"Sign in to post"', replace: '"lf.signPrompt":"Sign in to post","demo.needSignIn":"Sign in to like or reCAW","demo.needProfile":"Create a profile to like or reCAW"'},
    {file: 'i18n.js', find: '"lf.signPrompt":"ログインして投稿"', replace: '"lf.signPrompt":"ログインして投稿","demo.needSignIn":"ログインすると、いいね・リポストができます","demo.needProfile":"プロフィールを作ると、いいね・リポストができます"'},
    // Only en and ja carry the demo.* strings. Every other language throws
    // "Unregistered message" and the Journal fails to load, so fall back to
    // the English text for any demo.* string a language lacks.
    {file: 'i18n.js', find: 'window.cawLanguage = startLanguage(messages);', replace: "for (const lang of Object.keys(messages)) for (const key of Object.keys(messages.en)) if (key.startsWith('demo.') && !Object.hasOwn(messages[lang], key)) messages[lang][key] = messages.en[key];\n  window.cawLanguage = startLanguage(messages);"},
  ],
  append: [{
    file: 'reading.css',
    text: '#main .note .note-actions:has(.ink-guest-hint){flex-wrap:wrap}#main .note .ink-numbers a.ink-guest{color:inherit;text-decoration:none;border:1px dashed currentColor;border-radius:999px;padding:.1em .6em}#main .note .ink-numbers a.ink-guest:hover{text-decoration:underline}#main .note .ink-guest-hint{order:99;flex-basis:100%;opacity:.75;font-size:.78rem;margin-block-start:.2rem}',
  }],
};
