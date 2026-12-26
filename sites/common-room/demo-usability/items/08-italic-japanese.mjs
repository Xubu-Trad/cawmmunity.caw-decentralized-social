// Italic almost never worked in Japanese. "_斜体_" right after another
// letter was skipped, because any letter before "_" (kana and kanji too)
// made the renderer treat it as part of a word, like snake_case.
// - The I button now inserts "*...*", and a single "*" pair renders as italic
//   wherever it appears ("**" stays bold).
// - "_" keeps the snake_case rule only after ASCII letters, digits and "_",
//   so "テスト_斜体_" is italic while "TEST_x_" stays plain.
export default {
  id: 'italic-japanese',
  title: 'Italic works inside Japanese text (I inserts *...*)',
  edits: [
    {
      file: 'i-social.js',
      find: '\\*\\*[^*\\n]{1,420}\\*\\*|_[^_\\n]{1,420}_',
      replace: '\\*\\*[^*\\n]{1,420}\\*\\*|\\*[^*\\n]{1,420}\\*|_[^_\\n]{1,420}_',
    },
    {
      file: 'i-social.js',
      find: "tag=element(b?'strong':t[0]==='_'?'em':'code');",
      replace: "tag=element(b?'strong':(t[0]==='_'||t[0]==='*')?'em':'code');",
    },
    {
      file: 'i-social.js',
      find: "if(['@','#','_'].includes(t[0])&&before&&/[\\p{L}\\p{N}_.@]/u.test(before))continue;",
      replace: "if(['@','#'].includes(t[0])&&before&&/[\\p{L}\\p{N}_.@]/u.test(before))continue;if(t[0]==='_'&&before&&/[A-Za-z0-9_]/.test(before))continue;",
    },
    {
      file: 'i-social.js',
      find: "add('I','watch.italic','_','_')",
      replace: "add('I','watch.italic','*','*')",
    },
  ],
};
