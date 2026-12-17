  const shade=document.createElement('button');
  shade.type='button';
  shade.id='paper-mode';
  shade.hidden=true;
  plain?.before(shade);
  function updateView() {
    const mode=root.dataset.reading;
    ui.bind(plain,mode?'seal.art':'seal.plain');
    plain.title=ui.message(mode?'home.art':'home.dark');
    shade.hidden=!mode;
    const next=mode==='dark'?'home.light':'home.dark';
    shade.title=ui.message(next);
    shade.setAttribute('aria-label',shade.title);
    shade.textContent=mode==='dark'?'☼':'◐';
  }
  shade.onclick=()=>{
    if (!view) return;
    view.value=root.dataset.reading==='light'?'dark':'light';
    view.dispatchEvent(new Event('change',{bubbles:true}));
    updateView();
  };
