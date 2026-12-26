// The post preview had a menu to switch between "public post", "reCAW" and
// "notification" looks. Readers took it for a real action, and few people
// need the other looks before posting. The composer now always previews the
// post as a public post; the menu is not shown.
export default {
  id: 'preview-no-menu',
  title: 'Post preview shows the post only, no look-switching menu',
  edits: [{
    file: 'i-veil.js',
    find: '      preview.append(title);\n      box.append(format);',
    replace: '      preview.append(title);',
  }],
};
