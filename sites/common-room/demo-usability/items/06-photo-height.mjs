// A single photo could fill most of the screen in the feed. Cap its height;
// the existing enlarge button still opens it at full size.
export default {
  id: 'photo-height',
  title: 'Photos in the feed are capped in height, tap to enlarge',
  append: [{
    file: 'reading.css',
    text: '#main .note .note-photos img{max-block-size:min(360px,45vh)!important;object-fit:contain}#main .note .note-photos[data-photos="1"] button{max-inline-size:min(100%,520px)}#main .note .note-photos button[data-act=enlarge]{cursor:zoom-in}',
  }],
};
