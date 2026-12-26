// Quoting a post that itself quoted another one copied the inner quote too,
// flattened into one line, and pressing the button twice inserted the same
// quote twice. Quote only the post's own words, and only once per draft.
export default {
  id: 'single-quote',
  title: 'Quote copies one level only and is not inserted twice',
  edits: [{
    file: 'i-social.js',
    find: "const text=article.querySelector('.note-copy')?.textContent?.replace(/\\s+/gu,' ').trim();",
    replace: "const copy=article.querySelector('.note-copy')?.cloneNode(true);copy?.querySelectorAll('.folio-quote').forEach(q=>{const n=q.nextSibling;if(n?.nodeType===3&&n.data.startsWith('\\n'))n.data=n.data.slice(1);q.remove();});const text=copy?.textContent?.replace(/\\s+/gu,' ').trim();if(input.value.includes('> '+who+' · #journal/post/'+id+'\\n')||input.value.endsWith('> '+who+' · #journal/post/'+id)){input.focus({preventScroll:true});return;}",
  }],
};
