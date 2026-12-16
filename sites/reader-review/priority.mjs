// Display order for the website wording review and its offline form.
export const pinned=Object.freeze(['home.status','home.lead','post.prompt','feed.notice','globe.privacy',
  'privacy.public','privacy.signin','privacy.identity','guide.rules','review.adjust',
  'home.kicker','guide.tag',
  ...['phase','off','explore','available','hosted',
    'guideNow','example','examples','readOnly','proofOnly',
    'locked','reason','walletOps','namesOps','fundOps',
    'socialOps','relayOps','hostedNote','testNote','accountView',
    'accountWhy','walletOwn','walletAsset','walletGas','nameOwn',
    'currentName','creditLine','stakeLine','rewardsLine','earnedLine',
    'earningsDirect','earningsStake','explains','unavailable','ledgerTitle'].map(id=>'globe.'+id),
  ...['who','what','keep','vary','undo'].map(id=>'globe.'+id+'Text'),
  ...Array.from({length:14},(_,i)=>'decision.q'+String(i+1).padStart(2,'0')+'-trial')]);
