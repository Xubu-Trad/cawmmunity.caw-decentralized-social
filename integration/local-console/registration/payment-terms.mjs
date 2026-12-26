// Data-only labels for the disposable funded portal. No economics live here.
// Japanese is a draft. Keep the English action/receipt record alongside it.
export const copy={
  en:{
    post:'Publish',reply:'Reply',like:'Like',liked:'Liked',recaw:'reCAW',follow:'Follow',following:'Following',
    deposit:'Deposit to username',withdraw:'Withdraw to wallet',stake:'Stake username credit',unstake:'Unstake to username',
    postOrReply:'Post or reply',fees:'Action fees',local:'Local test network',fee:'Action fee',direction:'Direction',
    review:'Review',reviewAction:'Review action',action:'Action',details:'Transaction details',cost:'test CAW',public:'public',
    use:'Fees use the selected name’s credit. Your wallet pays local network gas separately. Your other names cannot earn from your payment.',
    originalPost:'Original post by',writer:'Publishing wallet',changed:'This post was published from a different wallet than the current owner’s. The direct share goes to the username’s credit. Its current owner can withdraw it.',
    postId:'Ledger post ID',
    records:'Compare wallets and ownership periods',
    kept:'The name has stayed with the publishing wallet since this post. Its owner can withdraw the name’s share.',
    moved:'This name changed hands. The new holder can withdraw its share. The publishing wallet no longer controls the name.',
    back:'The name returned to the publishing wallet in a later ownership period. Its holder can withdraw the name’s share again.',
    returned:'The publishing wallet owns the name again in a later ownership period.',
    noPool:'No eligible stake remains after excluding the payer’s names. The entire action is blocked, including any direct share. No CAW has been charged.',
    activity:'Activity',savedAction:'Saved action or approval',recheck:'Recheck receipt',followingLink:'Following ↗',
    pending:'A transaction hash alone does not prove delivery. Check the receipt before retrying.',
    historyNote:'Recheck without submitting again. This browser keeps history separately for each wallet and deployment.',
    none:'No saved transactions for this wallet yet.',connectHistory:'Connect your wallet to load saved transactions.',
    missing:'Receipt unavailable. Delivery is unconfirmed. Recheck the saved hash before retrying.',
    changedReview:'The action or its recipient changed. Review again before signing.',
    reverted:'Transaction reverted. Network gas may still have been spent.',
    gas:'The wallet also pays network gas in local test ETH. Check the estimate in your wallet.',
    pool:'Eligible stakers',author:'Author’s username',target:'Followed username',payee:'Recipient',credited:'Recipient (username credit)',from:'From',
    nameBalance:'NFT credit',owner:'Current owner',epoch:'ownership period (starts at 1)',original:'Original transaction',
    noFunds:'Not enough NFT credit. In Wallet, deposit to this username or unstake.',
    unknown:'This name is not registered. Check the spelling before following.',
    badName:'Use lowercase letters and digits.',
    carry:'Transferring this NFT gives the new owner its available credit, stake and future income, even outside this app. The new owner can withdraw. Listing does not lock the balance. The seller can still withdraw before transfer.',
    depositPath:'Wallet → NFT',withdrawPath:'NFT → Wallet',stakePath:'Credit → Stake',unstakePath:'Stake → Credit',
    address:'Wallet',contract:'Funded ledger',amount:'CAW amount',text:'Post text',hash:'Original post transaction hash',name:'Username to follow',
    write:'Sign & publish',pay:'Sign & pay',sign:'Sign action',approve:'Approve exact amount',
    ready:'Ready for signature.',another:'Approval only. Review again to pay.',
    first:'First approve the exact amount. Payment requires a separate signature.',
    final:'Signing now sends the payment and records the action.',
    setup:'Connect the wallet that owns your username or register a new one. Your draft stays on this page.',
    working:'Checking…',waiting:'Waiting for wallet…',open:'Open wallet',close:'Close review',
    price:'1. Review price',allow:'2. Approve price',register:'3. Register',recipient:'NFT recipient',
    enough:'Existing allowance covers this price.',spender:'Approve this amount for',sink:'Local sink',
    loaded:'Ready to register.',need:'Review the price, then approve it in your wallet.',
    heading:'New action',scope:'Local test only · no real funds',distribution:'Staking rewards exclude your names.',
    needed:'Required',available:'Available',staked:'Staked CAW',direct:'Direct earnings',rewards:'Staking rewards',
    token:'Test token',separate:'Approving does not deposit funds. Review the deposit separately.'
  },
  ja:{
    post:'投稿',reply:'返信',like:'いいね',liked:'いいね済み',recaw:'reCAW',follow:'フォロー',following:'フォロー中',
    deposit:'ユーザー名に入金',withdraw:'ウォレットに出金',stake:'残高をステーキング',unstake:'ステーキングを解除',
    postOrReply:'投稿・返信',fees:'操作ごとの手数料',local:'ローカルテスト環境',fee:'操作手数料',direction:'移動先',
    review:'内容を確認',reviewAction:'操作内容を確認',action:'操作',details:'取引の詳細（原文）',cost:'テスト用 CAW',public:'公開',
    use:'手数料は選んだユーザー名の残高から引かれます。ガス代はウォレットで別途支払います。自分が持つ他のユーザー名にも、この支払いの報酬は入りません。',
    originalPost:'投稿元:',writer:'投稿時のウォレット',changed:'この投稿を公開したウォレットと、現在の所有者のウォレットは異なります。支払いはユーザー名の残高に入り、現在の所有者が出金できます。',
    postId:'台帳上の投稿 ID',
    records:'ウォレットと所有者の代数を比較',
    kept:'投稿後、このユーザー名の所有者は変わっていません。投稿時のウォレットの所有者がユーザー名の取り分を出金できます。',
    moved:'投稿後、所有者が変わりました。ユーザー名の取り分を出金できるのは、投稿時のウォレットの所有者ではなく、現在の所有者です。',
    back:'このユーザー名は、ほかの所有者を経て投稿時のウォレットに戻っています（所有者の代数は変わっています）。現在は、その所有者が再びユーザー名の取り分を出金できます。',
    returned:'このユーザー名は投稿時のウォレットに戻っています（所有者の代数は変わっています）。',
    noPool:'支払者のユーザー名を除くと、対象となるステーキングがありません。直接の支払いを含め、操作全体を実行できません。CAW は引かれていません。',
    activity:'アクティビティ',savedAction:'保存済みの操作または承認',recheck:'取引結果を再確認',followingLink:'フォロー中 ↗',
    pending:'取引ハッシュだけでは送信先への到達を確認できません。再送する前に取引結果を確認してください。',
    historyNote:'再送せずに取引結果を確認できます。履歴はこのブラウザでウォレットと環境ごとに保存されます。',
    none:'このウォレットの保存済み取引はまだありません。',connectHistory:'ウォレットを接続すると保存済みの取引が表示されます。',
    missing:'取引結果を取得できず、到達は未確認です。再送する前に保存済みのハッシュを再確認してください。',
    changedReview:'操作内容または受取先が変わりました。署名する前にもう一度確認してください。',
    reverted:'取引は失敗しました（リバート）。ガス代はかかった可能性があります。',
    gas:'ガス代は、ウォレットからローカルのテスト用 ETH で別途支払います。ウォレットで見積もりを確認してください。',
    pool:'対象のステーキング参加者',author:'投稿者のユーザー名',target:'フォロー先のユーザー名',payee:'受取先',credited:'受取先（ユーザー名の残高）',from:'支払元',
    nameBalance:'NFT の利用可能残高',owner:'現在の所有者',epoch:'所有者の代数（初代は1）',original:'元の取引',
    noFunds:'NFT の利用可能残高が足りません。ウォレット画面で、このユーザー名に入金するか、ステーキングを解除してください。',
    unknown:'未登録のユーザー名です。フォローする名前を確認してください。',
    badName:'半角の英小文字と数字を使ってください。',
    carry:'この NFT を譲渡すると、アプリ外での譲渡でも、利用可能残高・ステーキング分・今後の収益が新しい所有者に移ります。新しい所有者は出金できます。出品中も残高は固定されません。譲渡までに出金される可能性があります。',
    depositPath:'ウォレット → NFT',withdrawPath:'NFT → ウォレット',stakePath:'残高 → ステーキング',unstakePath:'ステーキング → 残高',
    address:'ウォレット',contract:'残高管理コントラクト',amount:'CAW の数量',text:'投稿本文',hash:'元の投稿の取引ハッシュ',name:'フォロー先のユーザー名',
    write:'署名して投稿',pay:'署名して支払う',sign:'署名して実行',approve:'この金額のみ承認',
    ready:'署名できます。内容を確認してください。',another:'今回は承認のみです。支払いには再度確認が必要です。',
    first:'先にこの金額のみを承認します。支払いには別の署名が必要です。',
    final:'署名すると支払いが実行され、操作が記録されます。',
    setup:'ユーザー名を所有するウォレットを接続するか、新しく登録してください。下書きはこのページに残ります。',
    working:'確認中…',waiting:'ウォレットでの確認待ち…',open:'ウォレットを開く',close:'確認画面を閉じる',
    price:'1. 価格を確認',allow:'2. 金額を承認',register:'3. 登録',recipient:'NFT の受取先',
    enough:'承認済みの金額で登録できます。',spender:'この金額の使用を承認する相手',sink:'ローカルの送付先',
    loaded:'登録できます。',need:'価格を確認し、ウォレットでこの金額を承認してください。',
    heading:'新しい操作',scope:'ローカルテスト専用・実資金は使いません',distribution:'自分のユーザー名は報酬の分配対象外です。',
    needed:'必要額',available:'利用可能残高',staked:'ステーキング中の CAW',direct:'直接の収益',rewards:'ステーキング報酬',
    token:'テスト用トークン',separate:'この承認だけでは入金されません。入金は改めて確認してください。'
  }
};

// Only ASCII case folding, with one optional @. Never map lookalike characters
// (for example the Kelvin sign) to another person's registered name.
export function typedName(text){
  const value=text.trim();
  return /^@?[A-Za-z0-9]+$/.test(value)?value.replace(/^@/,'').toLowerCase():value;
}
export const localeFor=tag=>/^ja(?:-|$)/i.test(tag)?'ja':'en';
export const amountText=wei=>{
  const raw=String(wei);
  if(!/^(?:0|[1-9][0-9]*)$/.test(raw))throw Error('Invalid balance.');
  const units=BigInt(raw),fraction=String(units%10n**18n).padStart(18,'0').replace(/0+$/,'');
  return (units/10n**18n).toLocaleString('en-US')+(fraction?'.'+fraction:'');
};

export function splitText(label,kind,quote){
  const {fee,direct,pool}=quote;
  if(!fee)return label[kind+'Path'];
  if(![fee,direct,pool].every(n=>Number.isSafeInteger(n)&&n>=0)||direct+pool!==fee)throw Error('Invalid payment split.');
  return [direct&&label[kind==='follow'?'target':'author']+' '+direct.toLocaleString('en-US')+' CAW',
    label.pool+' '+pool.toLocaleString('en-US')+' CAW'].filter(Boolean).join(' · ');
}

// Both payment surfaces use the publication record checked against the
// ledger and the recipient at the reviewed block. A name can return to the
// same wallet in a later epoch. Comparing wallet strings alone misses that.
export function authorLines(label,{original:o,payment:p}){
  if(!['like','recaw'].includes(p.kind))return [];
  const address=x=>typeof x==='string'&&/^0x[0-9a-f]{40}$/i.test(x)&&BigInt(x)!==0n;
  const period=x=>typeof x==='string'&&/^[1-9][0-9]{0,77}$/.test(x)&&BigInt(x)<2n**256n;
  if(!o||o.name!==p.payee||!address(o.writer)||!address(p.recipient)||
      !period(o.epoch)||!period(p.targetEpoch)||BigInt(o.epoch)>BigInt(p.targetEpoch))
    throw Error(label.changedReview);
  const moved=o.writer.toLowerCase()!==p.recipient.toLowerCase();
  // CawUsernameRegistration._update increments only when from and to
  // differ. One ownership change cannot end at the starting address.
  const changes=BigInt(p.targetEpoch)-BigInt(o.epoch);
  if(moved?changes===0n:changes===1n)throw Error(label.changedReview);
  const line=label.writer+' '+o.writer+' · '+label.epoch+' '+o.epoch;
  return o.epoch===p.targetEpoch?[line]:[line,moved?label.changed:label.returned];
}

export function reviewLines(label,r,quote,token){
  const p=r.payment;
  if(!p.funded||!Object.hasOwn(label,p.kind)||quote.fee&&BigInt(p.amount)!==BigInt(quote.fee)*10n**18n||
      !!quote.direct!==!!p.payee||p.approval!==r.needsApproval)throw Error('Payment terms changed.');
  return [
    label[p.kind]+' · '+amountText(p.amount)+' '+label.cost,
    '@'+p.name+' · '+label.epoch+' '+p.epoch+' · '+label.nameBalance+' '+amountText(p.credit)+' CAW',
    splitText(label,p.kind,quote),
    p.payee&&label.credited+' @'+p.payee+' · '+label.epoch+' '+p.targetEpoch+' · '+label.owner+' '+p.recipient,
    ...authorLines(label,r),
    quote.fee&&label.distribution,
    label.address+' '+p.sender,label.contract+' '+p.target,
    p.approval&&label.token+' '+token,
    p.approval&&label.separate,
    p.kind==='deposit'&&label.carry,
    label.gas,label.pending
  ].filter(Boolean).join('\n');
}

// A name can change hands. State who can withdraw now, even on a return.
// Validate the full record before making the compact view. No new payment path.
export function reactionReview(label,r,quote,token){
  const p=r.payment;
  if(!['like','recaw'].includes(p.kind))return null;
  const details=reviewLines(label,r,quote,token)+'\n'+label.postId+' '+p.reference;
  const id=(s,width)=>typeof s==='string'&&s.length===2+width&&/^0x[0-9a-f]+$/i.test(s)&&BigInt(s)>0n;
  const name=s=>typeof s==='string'&&/^[a-z0-9]+$/.test(s);
  const units=s=>typeof s==='string'&&/^[1-9][0-9]{0,77}$/.test(s)&&BigInt(s)<2n**256n;
  if(!name(p.payee)||!name(p.name)||p.payee===p.name||!id(p.reference,64)||
      !id(p.sender,40)||!id(p.target,40)||p.sender.toLowerCase()===p.recipient.toLowerCase()||
      !units(p.epoch)||!units(p.amount)||!units(p.credit)||BigInt(p.credit)<BigInt(p.amount)||
      !(quote.fee>0&&quote.direct>0)||p.approval||r.needsApproval!==false)
    throw Error(label.changedReview);
  const moved=r.original.writer.toLowerCase()!==p.recipient.toLowerCase();
  const state=moved?'moved':r.original.epoch===p.targetEpoch?'kept':'back';
  const leg=amount=>amount.toLocaleString('en-US')+' CAW';
  return {
    state,
    title:label[p.kind]+' · '+amountText(p.amount)+' '+label.cost,
    split:'@'+p.payee+' +'+leg(quote.direct)+'  ·  '+label.pool+' +'+leg(quote.pool),
    who:label[state],
    from:label.from+' @'+p.name+'  ·  '+label.available+' '+amountText(p.credit)+' CAW',
    details
  };
}

export function explainError(err,label){
  if(err.code==='NO_ELIGIBLE_STAKE')return label.noPool;
  if(err.code==='NOT_REGISTERED')return label.unknown;
  if(err.code==='LOW_CREDIT')return [label.noFunds,label.needed+' '+amountText(err.needed)+' CAW',
    label.available+' '+amountText(err.available)+' CAW'].join(' ');
  return err.shortMessage||err.message||'Could not complete the request.';
}
