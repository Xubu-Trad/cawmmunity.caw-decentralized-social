// A profile lists the person's posts and reCAWs together, but a reCAWed post
// looked exactly like their own. On a profile page, a post by someone else
// now carries a small "↻ @name · reCAW" line. Uses the existing feed.share
// label, so every language already has the word.
export default {
  id: 'recaw-mark',
  title: 'Profile marks posts that the person reCAWed',
  edits: [
    {
      file: 'i-social.js',
      find: 'const mediaByID=new Map();',
      replace: "const mediaByID=new Map();function recawBy(p){const m=/^#journal\\/u\\/([^/?#]+)/.exec(location.hash);if(!m)return '';let who='';try{who=decodeURIComponent(m[1])}catch{return ''}if(!who||who===p.name)return '';return '<p class=\"demo-recaw\">↻ <bdi>@'+escape(who)+'</bdi> · '+L('feed.share')+'</p>'}",
    },
    {
      file: 'i-social.js',
      find: '<div class="note-source">${p.parent ?',
      replace: '${recawBy(p)}<div class="note-source">${p.parent ?',
    },
  ],
  append: [{
    file: 'reading.css',
    text: '#main .note .demo-recaw{margin:.1rem 0 .3rem;font-size:.82em;opacity:.8}',
  }],
};
