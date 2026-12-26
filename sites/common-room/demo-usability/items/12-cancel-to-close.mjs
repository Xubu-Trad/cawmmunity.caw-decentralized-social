// With Preview next to Post, a Cancel button left alone below the composer
// was easy to hit by mistake. The dialog's top-right close button already
// does the same thing (the draft stays in this tab either way), so Cancel is
// dropped and the close button is named "Cancel" while the composer is open.
// Needs 11-preview-by-send.
export default {
  id: 'cancel-to-close',
  title: 'Composer Cancel moves to the top-right close button',
  edits: [
    {
      file: 'i-veil.js',
      find: "pair.append(action,send); bar.append(cancel); }",
      replace: "pair.append(action,send); bar.hidden = true; }",
    },
    {
      file: 'i-veil.js',
      find: "      active.closed=()=>{desk.hidden=true;flag();};",
      replace: "      const shut = active.root.querySelector('.lf-close');\n      if (send && shut) setTimeout(() => { shut.setAttribute('aria-label', message('lf.cancel')); shut.title = message('lf.cancel'); }, 0);\n      active.closed=()=>{desk.hidden=true;flag();if (send && shut) { shut.removeAttribute('aria-label'); shut.removeAttribute('title'); }};",
    },
  ],
};
