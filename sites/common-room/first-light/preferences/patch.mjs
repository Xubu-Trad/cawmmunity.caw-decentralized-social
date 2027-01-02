import assert from 'node:assert/strict';
import {source,patch} from './tools.mjs';
import {translation} from './translation.mjs';
import {practice,wallet} from './wallet.mjs';

// No change to authentication, queries, attribution, posts or draft storage.
// Every activity badge reflects a field on the validated row in that view.
function social(js){
  return patch(js,[
    ['    function guest() {',
     `    function reasons(p){
      if(!activity||!state.me)return '';
      const keys=[];
      if(p.author===state.me.id)keys.push([p.parent?'↳':'✎',p.parent?'feed.replies':'visit.posts']);
      if(p.replyToViewer===1)keys.push(['↩','visit.inbox']);
      if(p.liked===1)keys.push(['♥','feed.like']);
      if(p.shared===1)keys.push(['↻','feed.share']);
      return keys.map(([mark,key])=>'<span><i aria-hidden="true">'+mark+
        '</i> <span data-msg="'+key+'"></span></span>').join('');
    }
    function guest() {`],
    [`\${activity&&p.replyToViewer?'<div class="your-reply" data-msg="visit.inbox"></div>':''}`,
     "${activity&&state.me?'<div class=\"activity-reasons\">'+reasons(p)+'</div>':''}"],
    ["        Object.assign(row,{liked,likes,shared,shares});",
     `        Object.assign(row,{liked,likes,shared,shares});
        if(activity)for(const b of root.querySelectorAll('.note[data-note]>.activity-reasons')){
          if(b.parentNode.dataset.note!==String(row.id))continue;
          // reasons produces only fixed symbols and local message IDs.
          b.innerHTML=reasons(row);
          window.cawLanguage.refresh(b);
        }`],
    ['<a class="return-to-boards" href="#boards" data-msg="feed.boardLink"></a>',
     `<nav class="room-return" data-access="nav.boards"><a class="return-to-boards" href="#boards" data-msg="feed.boardLink"></a>`+
     `<a href="#journal" data-msg="visit.all"></a>'+(me?'<a href="#journal/activity" data-msg="visit.activity"></a>':'')+'</nav>`],
    ["L('visit.guest')+signIn+'</div><p>'+L('feed.intro')+",
     "L('visit.guest')+signIn+'</div><p class=\"signin-steps\">'+L('feed.intro')+"],
    ['<div class="guest"><p>${disclosure}</p>', '<div class="guest"><p class="signin-steps">${disclosure}</p>']
  ]);
}
const edits={
  'practice.js':practice,'wallet.js':wallet,'room.js':translation,'i-social.js':social,
  'reading.css':css=>css+'\n'+source('preview.css')
};
export const files=Object.freeze(Object.keys(edits));
export function update(name,original){
  assert(files.includes(name));
  const changed=edits[name](original);
  assert.notEqual(original,changed);
  return changed;
}
