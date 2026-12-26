// "Reply publicly" suggests a private reply exists. Every reply is public and
// the page already says so above the form, so the button just says "Reply".
// English and Japanese only in this demo.
export default {
  id: 'reply-label',
  title: 'Composer button says "Reply" instead of "Reply publicly"',
  edits: [
    {file: 'i18n.js', find: '"post.reply":"Reply publicly"', replace: '"post.reply":"Reply"'},
    {file: 'i18n.js', find: '"post.reply":"公開で返信"', replace: '"post.reply":"返信"'},
  ],
};
