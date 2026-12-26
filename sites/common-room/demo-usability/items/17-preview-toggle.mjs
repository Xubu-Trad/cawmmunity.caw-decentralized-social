// The preview had its own "Back to editing" button under the preview card.
// It only closed the preview, so it is dropped:
// - "Preview" closes the preview when pressed again. While open it shows a
//   ring (aria-expanded="true") and keeps its width and place.
// - On a phone a long post pushes "Preview" / "Post" off screen while the
//   preview is read, so the preview heading gets a small "Close" on its right.
// Either way the cursor goes back to the text box, as "Back to editing" did.
// Applies to the signed-out draft, the post composer and the reply composer.
export default {
  id: 'preview-toggle',
  title: 'Preview closes from the same button or a small Close, no "Back to editing"',
  edits: [
    {
      file: 'i-veil.js',
      find: '    box.append(preview,back);',
      replace: '    box.append(preview);',
    },
    {
      file: 'i-veil.js',
      find: '    box.prepend(caption);',
      replace: "    const demoHead = node('div','demo-preview-head');\n    const demoClose = button('demo-preview-close','read.close');\n    demoClose.onclick = () => back.onclick();\n    demoHead.append(caption,demoClose);\n    box.prepend(demoHead);",
    },
    {
      file: 'i-veil.js',
      find: '      if (!box.hidden) { hide(); return; }',
      replace: "      if (!box.hidden) { hide(); input.focus({preventScroll:true}); input.scrollIntoView({block:'nearest',behavior:'instant'}); return; }",
    },
    {
      file: 'i-veil.js',
      find: "      (box.querySelector('select') || back).focus({preventScroll:true});",
      replace: "      box.querySelector('select')?.focus({preventScroll:true});",
    },
  ],
  append: [{
    file: 'reading.css',
    text: 'html button.lf-review[aria-expanded=true]{outline:2px solid currentColor!important;outline-offset:-2px!important;font-weight:700!important;opacity:1!important}\nhtml .demo-preview-head{display:flex;align-items:center;justify-content:space-between;gap:.75rem}\nhtml .demo-preview-head > .demo-preview-close{min-block-size:0!important;padding:.2rem .6rem!important;font-size:.8rem!important}',
  }],
};
