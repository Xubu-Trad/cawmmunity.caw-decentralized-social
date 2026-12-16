import assert from 'node:assert/strict';

// The route allowlist is shared with our asset inventory. Never turn URL,
// storage or member content into a path. The chapter and topic use distinct art.
export function installPaintings(s, collection) {
  const active=Object.fromEntries(collection.map(({topic,file,x,y})=>[topic,[file.split('.')[0],x,y]]));
  const replace=(before,after)=>{
    assert.equal(s.split(before).length,2,before);
    s=s.replace(before,()=>after);
  };
  replace("  const sets = [","  const royal = new Map(Object.entries("+JSON.stringify(active)+"));\n  const sets = [");
  replace("function paintScene(img, id) {","function paintScene(img, id, chapter = img?.dataset.chapter === 'yes') {");
  replace("    const i = rows.indexOf(name);",`    const i = rows.indexOf(name);
    const leaf = theme==='king' && royal.get(chapter?'chapter-'+id:id);
    if(chapter)img.dataset.chapter='yes';`);
  replace("    scene(img, theme, i, face);",`    const banner=frame.parentElement.matches('.reader-banner');
    if(leaf){
      frame.dataset.plate=leaf[0];
      img.loading = frame.closest('a[data-topic],h2') ? 'lazy' : 'eager';
      img.fetchPriority = banner?'high':'auto';
      crop(img,leaf[0],2.7,1,0,1,leaf[1],leaf[2]);
    }else{
      delete frame.dataset.plate;
      img.removeAttribute('loading');
      img.removeAttribute('fetchpriority');
      scene(img, theme, i, face);
    }
    const oldZoom=frame.parentElement.querySelector(':scope > .illuminate');
    if(!leaf && oldZoom)oldZoom.remove();
    if(leaf && banner && !oldZoom) {
      const host=frame.parentElement, button=document.createElement('button');
      const name=()=>host.querySelector('h1')?.textContent.trim() || window.cawLanguage.message('nav.journal');
      button.type='button';
      button.className='illuminate';
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-label',window.cawLanguage.message('theme.zoom',{name:name()}));
      button.addEventListener('click',()=>enlarge(id,name(),chapter));
      host.append(button);
    }`);
  replace("if (theme !== 'vale' && (inset","if (!leaf && theme !== 'vale' && (inset");
  replace("function enlarge(id, label) {","function enlarge(id, label, chapter=false) {");
  replace("paintScene(picture, id);","paintScene(picture, id, chapter);");
  replace("zoom.onclick = () => enlarge(id,label.textContent);","zoom.onclick = () => enlarge(id,label.textContent,true);");
  replace("      paintScene(img, id);","      paintScene(img, id, true);");
  replace("    for(const zoom of document.querySelectorAll('.reader-zoom')){",`    for(const button of document.querySelectorAll('.illuminate')){
      const name=button.parentElement.querySelector('h1')?.textContent;
      if(name)button.setAttribute('aria-label',window.cawLanguage.message('theme.zoom',{name}));
    }
    for(const zoom of document.querySelectorAll('.reader-zoom')){`);
  return s;
}
