// On My profile, the rarely used data links (privacy, download your data,
// delete the profile) sat between Save profile and the new "How the site looks
// for you" box, so that box was hard to find. Now the order is: profile editor
// (picture, username, about, Save profile, View profile), then the look box,
// then a last box with privacy, download and delete. Sign out is dropped from
// this page once a profile exists, because the seal menu has it (it stays for
// someone who is signed in but has not made a profile yet). Needs 28.
export default {
  id: 'profile-order',
  title: 'My profile: editor, then the look box, then data and deletion last',
  edits: [
    {
      file: 'i-social.js',
      find: '      demoSeal(state.me);',
      replace: '      demoSeal(state.me);\n      demoProfileOrder(root);',
    },
    {
      file: 'i-social.js',
      find: '  function openJournal(root, path, board, topics) {',
      replace: `  function demoProfileOrder(root) {
    const editor = root.querySelector('.profile-editor');
    const look = root.querySelector('.demo-look');
    if (!editor || !look) return;
    editor.querySelector('.note-actions a[href^="/signout-with-chatgpt"]')?.remove();
    const data = document.createElement('section');
    data.className = 'profile-editor demo-profile-data';
    const privacy = editor.querySelector('a[href="#privacy"]')?.closest('p');
    for (const el of [privacy, editor.querySelector('[data-act=export]'), editor.querySelector('details.exit')])
      if (el) data.append(el);
    if (data.childElementCount) look.after(data);
  }
  function openJournal(root, path, board, topics) {`,
    },
  ],
  append: [{
    file: 'reading.css',
    text: [
      '.demo-profile-data{display:grid;gap:.6rem;justify-items:start}',
      '.demo-profile-data details.exit{justify-self:stretch}',
      '.demo-look{margin-block:1.25rem}',
    ].join('\n'),
  }],
};
