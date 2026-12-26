// The text preview left out attached images, and a reply preview was headed
// "Public post". The preview now shows copies of the attached images under
// the text (updated when images change) and a reply is headed "Reply" (no "public", which made the tester wonder
// whether a private reply exists; same string as 02-reply-label).
export default {
  id: 'preview-photos',
  title: 'Preview shows attached images; reply preview says Reply',
  edits: [
    {
      file: 'i-veil.js',
      find: "format.value==='notification'?'lf.alert':'lf.publicLabel');",
      replace: "format.value==='notification'?'lf.alert':location.hash.startsWith('#journal/post/')?'post.reply':'lf.publicLabel');",
    },
    {
      file: 'i-veil.js',
      find: "        if(!dm)text.dispatchEvent(new CustomEvent('caw:format-preview',{detail:input,bubbles:true}));",
      replace: "        if(!dm)text.dispatchEvent(new CustomEvent('caw:format-preview',{detail:input,bubbles:true}));\n        if(!dm)demoPhotos();",
    },
    {
      file: 'i-veil.js',
      find: "    function hide() {\n      box.hidden = true;\n      text.textContent = '';",
      replace: `    function demoPhotos() {
      preview.querySelector('.demo-preview-photos')?.remove();
      const scope = input.closest('dialog') || input.closest('.live-grid');
      const media = scope ? [...scope.querySelectorAll('.photo-draft :is(img,video)')] : [];
      if (!media.length) return;
      const row = document.createElement('div');
      row.className = 'demo-preview-photos';
      for (const m of media) {
        const c = m.cloneNode(true);
        c.removeAttribute('id');
        if (c.tagName === 'VIDEO') { c.muted = true; c.controls = false; }
        row.append(c);
      }
      preview.append(row);
    }
    function hide() {
      preview.querySelector('.demo-preview-photos')?.remove();
      box.hidden = true;
      text.textContent = '';`,
    },
    {
      file: 'i-veil.js',
      find: '    input.addEventListener(\'input\',sync);\n    sync();\n    return {box,action,sync};',
      replace: '    input.addEventListener(\'input\',sync);\n    input.addEventListener(\'caw:media\',sync);\n    sync();\n    return {box,action,sync};',
    },
  ],
  append: [{
    file: 'reading.css',
    text: '#main .demo-preview-photos,dialog .demo-preview-photos{display:flex;flex-wrap:wrap;gap:.5rem;margin-block-start:.65rem}\n.demo-preview-photos :is(img,video){max-height:12rem;max-width:100%;inline-size:auto;border-radius:.5rem;object-fit:cover}',
  }],
};
