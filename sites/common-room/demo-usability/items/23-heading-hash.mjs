// The first line of any multi-line post (up to 82 characters) became a
// heading, so people got a heading they did not ask for. Now only a first line
// that starts with "# " (hash and a space) is a heading, shown without the
// "# ". A hashtag such as "#CAW" at the start is still a hashtag. A one-line
// post can be a heading too.
export default {
  id: 'heading-hash',
  title: 'First line is a heading only when it starts with "# "',
  edits: [
    {
      file: 'i-social.js',
      find: "first=i===0&&!quote&&line.length>0&&line.length<=82&&sections.length>1&&sections.slice(1).join('').trim();",
      replace: "first=i===0&&line.startsWith('# ')&&line.length<=84&&line.slice(2).trim().length>0;",
    },
    {
      file: 'i-social.js',
      find: '      let pos=quote?2:0;',
      replace: '      let pos=(quote||first)?2:0;',
    },
  ],
};
