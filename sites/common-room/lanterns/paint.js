  function span(name) {
    const node=document.createElement('span');
    node.className=name;
    return node;
  }
  function image(node,file) {
    const url=new URL(file+'.webp',base).href;
    node.classList.add('folio');
    if(node.tagName==='IMG') {
      if(node.src!==url)node.src=url;
    } else {
      node.style.backgroundImage='url("'+url+'")';
    }
  }
  function paintScene(img, id, chapter=img?.dataset.chapter==='yes') {
    if(!img?.parentElement)return;
    const active=document.documentElement.dataset.theme;
    const theme=allowedThemes.includes(active)?active:'vale';
    if(img.dataset.sceneTopic===id&&img.dataset.scenePreset===theme&&img.dataset.chapter===(chapter?'yes':'no'))return;
    img.dataset.sceneTopic=id;
    img.dataset.scenePreset=theme;
    img.dataset.chapter=chapter?'yes':'no';
    const section=chapter?'chapter-'+id:id;
    const file=artwork(theme,section);
    let frame=img.parentElement;
    if(!frame.classList.contains('reader-art')) {
      frame=span('reader-art');
      frame.setAttribute('aria-hidden','true');
      img.replaceWith(frame);
      frame.append(img);
    }
    frame.querySelector('.reader-blackout')?.remove();
    frame.classList.remove('is-awake');
    const host=frame.parentElement;
    const banner=host.matches('.reader-banner');
    const face=id==='boards'&&['xubu','shiba','gilgamesh'].includes(theme);
    if(face)frame.dataset.face=theme;
    else delete frame.dataset.face;
    frame.dataset.plate=file;
    img.alt='';
    img.className='reader-cell';
    img.removeAttribute('style');
    img.decoding='async';
    img.loading=host.closest('a[data-topic],h2')?'lazy':'eager';
    img.fetchPriority=banner?'high':'auto';
    image(img,file);
    if(face) {
      const blackout=span('reader-blackout');
      const eyes=span('reader-cell');
      image(eyes,file);
      blackout.append(eyes);
      frame.append(blackout);
    }
    if(!banner)return;
    if(!host.querySelector(':scope > .illuminate')){
      const button=document.createElement('button');
      const name=()=>host.querySelector('h1')?.textContent.trim()||'CAW';
      button.type='button';
      button.className='illuminate';
      button.setAttribute('aria-haspopup','dialog');
      button.setAttribute('aria-label',zoomTitle(name()));
      button.addEventListener('click',()=>enlarge(img.dataset.sceneTopic,name(),chapter));
      host.append(button);
    }
    document.dispatchEvent(new CustomEvent('caw:banner',{detail:frame}));
  }
