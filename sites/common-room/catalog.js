  // Evaluated inside the existing reader with the same escaping and direction rules.
  {
    const extra=/* LANGUAGES */;
    const boards=/* TOPICS */;
    const wordsByLanguage=/* LEXICON */;
    const phrases={};
    for(const [lang,strings] of Object.entries(extra)){
      const all=messages[lang];
      if(!all)throw Error('Missing base language');
      for(const [key,str] of Object.entries(strings)){
        if(key!=='topics')all['r.'+key]=str;
      }
      for(const [i,slug] of boards.entries()){
        all['board.'+slug]=strings.topics[i];
        // These are feed filters, not new private channels or NFT ownership.
        all['about.'+slug]=strings.topic+' · '+strings.topics[i]+'   /   '+all['globe.hostedNote'];
      }
      all['directory.hunt']=strings.flock;
      all['directory.succession']=strings.lore;
      const words=['hello','thanks','welcome'];
      const pack=wordsByLanguage[lang];
      all['r.support']=pack.support;
      for(const [i,name] of ['gothic','tablet','wire','folio','mono'].entries())all['r.paper.'+name]=pack.styles[i];
      phrases[lang]=Object.freeze([...words.map(k=>strings[k]),...pack.phrases]);
    }
    // Clarify what can be tried here before introducing execution evidence.
    Object.assign(messages.en,{
      'home.explore':'Explore CAW',
      'home.lead':'CAW is a community project in development. Read the public Journal, meet the builders or try a wallet with imaginary funds.',
      'guide.lead':'Run the CAW social app on your own computer. Follow a practice transaction from a local Ethereum chain to its receipt.',
      'guide.money':'What a future transaction would ask you to check',
      'globe.walletGas':'Sepolia ETH for network fees',
      'globe.offlineScope':'Try verifying an ETH balance on the Sepolia test network. It demonstrates how a public balance can be checked independently. No CAW is held here.',
      'globe.examples':'Practise with an invented wallet or compare fees. No real assets move.'
    });
    Object.assign(messages.ja,{
      'home.explore':'CAWを探求する',
      'home.lead':'CAWは、コミュニティのみんなでつくっている開発中のプロジェクトです。公開ジャーナルで交流したり、架空の残高でウォレットを試したりできます。',
      'guide.lead':'開発中のCAWの交流アプリを自分のパソコンで動かしてみましょう。パソコン内のテスト用チェーンで、投稿の取引とその処理結果を確認できます。',
      'guide.money':'将来、取引に署名する前に確認すること',
      'globe.walletGas':'Sepoliaのネットワーク手数料用のテストETH',
      'globe.offlineScope':'残高を自分で確かめる仕組みを、イーサリアムのテストネットSepoliaのETHで試せます。ここでCAWを預けたり送ったりすることはできません。',
      'globe.examples':'架空のウォレットで操作を試したり、手数料を比較したりできます。実際の資産は動きません。'
    });
    // Copy only the public language selector rows, never expose the catalog.
    Object.defineProperties(window,{
      cawLocales:{value:Object.freeze(languageNames.filter(([k])=>Object.hasOwn(extra,k)).map(r=>Object.freeze([...r])))},
      cawPhrases:{value:Object.freeze(phrases)},
      cawCarriedLanguage:{value:Boolean(here)}
    });
  }
