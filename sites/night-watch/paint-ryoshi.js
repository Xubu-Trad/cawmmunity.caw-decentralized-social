    }else if(theme==='ryoshi'){
      delete frame.dataset.plate;
      const board=Boolean(frame.closest('#boards')) || ['forum','boards'].includes(id);
      const plate=board ? 'shrine' : ['feed','threads','thread','compose','profile','following'].includes(name) ? 'desk' : 'lake';
      const ratio={lake:1672/941,desk:1859/846,shrine:1881/836}[plate];
      img.loading=banner?'eager':'lazy';
      img.fetchPriority=banner?'high':'auto';
      crop(img,'ryoshi-'+plate,ratio,1,0,1,.70,plate==='desk'?.57:.54);
