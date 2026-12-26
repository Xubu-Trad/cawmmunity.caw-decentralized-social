// Signed in, a thin "@name ... Sign out" row sat above every Journal list.
// The seal menu (top right) already holds your name, My profile and Sign out
// on every page and at phone width, so the row is dropped. Nothing else needs
// moving: the tabs keep their own 10 px gap to the heading or card below
// (checked on the lists and people's pages, also at 390 px). Needs 24.
export default {
  id: 'no-session-row',
  title: 'The "@name / Sign out" row above the lists is dropped (the seal menu has both)',
  edits: [
    {
      file: 'i-social.js',
      find: "      const actionBar=me?'<div class=\"session-member\">",
      replace: "      const actionBar=false&&me?'<div class=\"session-member\">",
    },
  ],
};
