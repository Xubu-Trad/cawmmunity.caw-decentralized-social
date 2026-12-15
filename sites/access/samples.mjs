// Draft parallel readings of seven public examples bundled with the reader.
// Do not import this in the worker, signing code or live Journal.
const examples=[
  {
    "id": "seed-post",
    "author": "pioneer",
    "text": "Build in the open. Keep the receipts. This local room is a sketch of the journey, with synthetic balances only.",
    "ja": "作業の過程を公開し、取引の記録を残しましょう。ここは手元で動かす試作版です。表示される残高はすべて架空のものです。"
  },
  {
    "id": "seed-signal",
    "author": "signal",
    "text": "A post can be inspected without pretending that its claim is true. Read the words. Check the record.",
    "ja": "投稿を検証できることと、その内容が正しいことは別です。書かれていることを読み、記録を確かめましょう。"
  },
  {
    "id": "seed-keeper",
    "author": "keeper",
    "text": "If one interface disappears, the records should still be useful. Local replay is a first check; permanent public storage is still unresolved.",
    "ja": "一つのアプリがなくなっても、記録を使い続けられるといいですね。手元での再現が第一歩です。誰でもずっと記録を読めるようにする方法は、まだ決まっていません。"
  },
  {
    "id": "seed-language",
    "author": "signal",
    "text": "A quiet interface should make room for every voice. مرحبًا · こんにちは · welcome.",
    "ja": "落ち着いた画面なら、どんな声にも耳を傾けられるはずです。مرحبًا · こんにちは · ようこそ。"
  },
  {
    "id": "opening",
    "author": "evergreen",
    "text": "Who else is testing the feed today? I just registered this name and sent my first CAW.",
    "ja": "今日、ほかにもフィードを試している人はいますか？ ちょうど名前を登録して、初めて CAW に投稿しました。"
  },
  {
    "id": "reply",
    "author": "nightowl",
    "text": "I am. Your post made it to my phone, and the receipt shows the whole payout.",
    "ja": "私もです。スマホにあなたの投稿が届きました。取引記録で分配の内訳も全部確認できました。"
  },
  {
    "id": "nested",
    "author": "evergreen",
    "text": "Great. I can see your reply and the original post together here.",
    "ja": "よかった。こちらでも元の投稿と返信が並んで見えます。"
  }
];

export function sampleReading(post) {
  if (!post || Object.hasOwn(post,'hash') || Object.hasOwn(post,'payouts')) return null;
  const found=examples.find(example=>example.id===post.id && example.author===post.author && example.text===post.text);
  return found?.ja ?? null;
}
