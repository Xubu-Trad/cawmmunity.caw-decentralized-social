// After 15-steady-header, the light/dark button kept an empty slot in the
// header in the illustrated view, which looked like a missing icon. The
// button only means something in the simple view (it switches plain light /
// plain dark; in the illustrated view it would just turn the simple view on),
// so it moves out of the header and into the Theme dialog, where it is shown
// only while the simple view is on. The header now holds Language, Theme and
// Simple only, so pressing Simple moves nothing. Needs 15-steady-header.
export default {
  id: 'shade-in-theme',
  title: 'Light/dark switch moves into the Theme dialog',
  edits: [
    {
      file: 'reading.js',
      find: '  plain?.before(shade);',
      replace: "  const demoShadeRow=document.createElement('p');\n  demoShadeRow.className='demo-shade-row';\n  demoShadeRow.append(shade);\n  document.querySelector('#theme-toggle')?.addEventListener('click',()=>setTimeout(()=>{\n    const picker=document.querySelector('dialog.theme-picker[open]');\n    if(!picker)return;\n    demoShadeRow.hidden=!root.dataset.reading;\n    if(!picker.contains(demoShadeRow))(picker.querySelector(':scope > .between')||picker.firstElementChild).after(demoShadeRow);\n  },0));",
    },
    {
      file: 'reading.js',
      find: "    shade.hidden=false;\n    shade.style.visibility=mode?'':'hidden';\n    shade.tabIndex=mode?0:-1;\n    shade.setAttribute('aria-hidden',String(!mode));",
      replace: "    shade.hidden=!mode;\n    demoShadeRow.hidden=!mode;",
    },
    {
      file: 'reading.js',
      find: "    shade.textContent=mode==='dark'?'☼':'◐';",
      replace: "    shade.textContent=(mode==='dark'?'☼ ':'◐ ')+shade.title;",
    },
  ],
  append: [{
    file: 'reading.css',
    text: 'html dialog.theme-picker .demo-shade-row{margin:.4rem 0 .8rem}\nhtml dialog.theme-picker #paper-mode{inline-size:auto!important;min-inline-size:0!important;padding:.45rem .9rem!important}',
  }],
};
