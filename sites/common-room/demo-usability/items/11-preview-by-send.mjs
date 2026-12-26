// "Preview" sat in a separate row under the composer, next to Cancel, far
// from the button it prepares for. It now sits directly left of
// "Post" / "Reply". The two are kept together, so on a narrow screen they
// move to their own row as a pair instead of splitting. Cancel stays below.
export default {
  id: 'preview-by-send',
  title: 'Preview button sits right before Post / Reply',
  edits: [{
    file: 'i-veil.js',
    find: '    bar.append(action,cancel);\n    desk.append(bar,box);',
    replace: "    const send = desk.querySelector('[data-act=publish]');\n    if (send) { const pair = node('span','demo-send-pair'); send.before(pair); pair.append(action,send); bar.append(cancel); }\n    else bar.append(action,cancel);\n    desk.append(bar,box);",
  }],
  append: [{
    file: 'reading.css',
    text: '#main .note-actions:has(> .demo-send-pair){flex-wrap:wrap;row-gap:.5rem}\n#main .note-actions:has(> .demo-send-pair) > #count{margin-inline-start:.75rem!important;margin-inline-end:0!important}\n#main .demo-send-pair{display:inline-flex;flex-wrap:nowrap;align-items:center;gap:.5rem;margin-inline-start:auto}',
  }],
};
