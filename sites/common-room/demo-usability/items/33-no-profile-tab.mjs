// "My profile" was both a Journal tab and an entry in the seal menu. The tab is
// dropped; the seal menu keeps My profile. On the profile pages no tab looks
// selected, the page heading ("Site profile") says where you are, the other
// tabs work as before, and #journal/profile still opens directly. Needs 24.
export default {
  id: 'no-profile-tab',
  title: 'My profile leaves the Journal tabs (it stays in the seal menu)',
  edits: [],
  append: [{
    file: 'reading.css',
    text: '#main .reader-tabs a[href="#journal/profile"]{display:none!important}',
  }],
};
