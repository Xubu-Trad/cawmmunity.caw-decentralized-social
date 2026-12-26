// B and I with nothing selected used to insert empty markers ("****", "__"),
// which then showed up literally in the post. Now they insert the button's own
// label as a placeholder and select it, so typing replaces it.
export default {
  id: 'format-buttons',
  title: 'B / I insert a selected placeholder when nothing is selected',
  edits: [{
    file: 'i-social.js',
    find: "const formatted=left==='> '?part.split('\\n').join('\\n> '):part;",
    replace: "const formatted=left==='> '?part.split('\\n').join('\\n> '):(part||(key?say(key):''));",
  }],
};
