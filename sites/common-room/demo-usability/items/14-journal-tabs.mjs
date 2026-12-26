// The Journal tabs (Latest / General / Conversations / Samples) did not stay
// put. "General" opened the board page, which drops the tabs for a
// "Browse topics" link, and "Samples" opened the sample reader with its own
// tab row, so there was no tab back to Latest (only the browser's Back).
// - Under #journal/..., the General board keeps the Journal tabs.
// - The sample reader shows the Journal tabs above its own sample tabs.
//   (Signed-in only tabs, Following and My profile, are not shown there.)
export default {
  id: 'journal-tabs',
  title: 'Journal tabs stay on every tab, so Latest is always one click away',
  edits: [
    {
      file: 'i-social.js',
      find: "${board?'<a class=\"return-to-boards\" href=\"#boards\" data-msg=\"feed.boardLink\"></a>':tabs()}",
      replace: "${board&&!location.hash.startsWith('#journal/')?'<a class=\"return-to-boards\" href=\"#boards\" data-msg=\"feed.boardLink\"></a>':tabs()}",
    },
    {
      file: 'i-journal.js',
      find: 'return [title, `<nav class="reader-tabs" data-access="feed.samples">${tabs}</nav>',
      replace: 'return [title, `<nav class="reader-tabs demo-journal-tabs" data-access="nav.journal"><a href="#journal" data-msg="feed.today"></a><a href="#journal/general" data-msg="nav.general"></a><a href="#journal/threads" data-msg="feed.threads"></a><a href="#journal/samples" aria-current="page" data-msg="feed.samples"></a></nav><nav class="reader-tabs" data-access="feed.samples">${tabs}</nav>',
    },
  ],
  append: [{
    file: 'reading.css',
    text: '#main .demo-journal-tabs + .reader-tabs{margin-block-start:.4rem;font-size:.92em}',
  }],
};
