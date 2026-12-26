// "返信する 0" reads like a button and a number at once. Keep the existing
// bubble icon and the count; the word stays for screen readers and as a tooltip.
export default {
  id: 'reply-count',
  title: 'Reply count shows as the bubble icon and a number',
  edits: [{
    file: 'i-social.js',
    find: '<a href="${link}" class="reply-link">${L(\'feed.reply\')} <bdi>${count(p.replies)}</bdi></a>',
    replace: '<a href="${link}" class="reply-link" title="${escape(say(\'feed.reply\'))}"><span class="demo-sr">${L(\'feed.reply\')}</span> <bdi>${count(p.replies)}</bdi></a>',
  }],
  append: [{
    file: 'reading.css',
    text: '.demo-sr{position:absolute!important;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}',
  }],
};
