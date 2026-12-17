  // Mount a single engraving in the canvas it describes. A viewport-fixed
  // border covers the navigation and the following panels on tall tablets.
  function frameArtwork() {
    const main=document.querySelector('#main');
    if (!main) return;
    const canvas=main.classList.contains('reading')
      ? main.querySelector('.reader:not([hidden]) .reader-banner')
      : main.querySelector('.hero .scene,.mast .scene');
    if (!canvas) return frame.remove();
    if (canvas!==frame.parentElement)
      canvas.insertBefore(frame,canvas.querySelector(':scope > figcaption'));
  }
  frameArtwork();
  addEventListener('hashchange',frameArtwork);
  addEventListener('pageshow',frameArtwork);
  document.addEventListener('caw:language',frameArtwork);
  const watchArt=new MutationObserver(frameArtwork);
  for (const view of document.querySelectorAll('#main .reader'))
    watchArt.observe(view,{childList:true,attributeFilter:['hidden']});
  watchArt.observe(document.querySelector('#main'),{attributeFilter:['class'],childList:true});
