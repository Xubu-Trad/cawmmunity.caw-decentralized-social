// 07-guest-actions sent signed-out Like / reCAW straight to the sign-in page,
// which skipped the notice next to "Sign in to post" (what ChatGPT may share,
// no guaranteed anonymity). Now they open that notice and scroll to it, so
// the person reads it before choosing "Sign in with ChatGPT". If the notice
// is not on the page, the link still goes to sign-in. Needs 07-guest-actions.
export default {
  id: 'guest-to-notice',
  title: 'Signed-out Like / reCAW open the sign-in notice first',
  edits: [{
    file: 'i-social.js',
    find: "go=state.signedIn?'':' target=\"_top\"'",
    replace: "go=state.signedIn?'':' target=\"_top\" data-demo-sign'",
  }],
  append: [{
    file: 'i-social.js',
    text: "document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a.ink-guest[data-demo-sign]');if(!a)return;const d=document.querySelector('.reader:not([hidden]) details.lf-sign');if(!d)return;e.preventDefault();d.open=true;d.scrollIntoView({block:'center'});d.querySelector('summary')?.focus({preventScroll:true});});",
  }],
};
