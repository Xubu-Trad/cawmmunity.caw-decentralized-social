// Public replies are ordinary paid publications. The reference is part of
// the signed text. No server database or second transaction determines links.
const hashPattern = /^0x[0-9a-f]{64}$/;
const reference = /^↳ (0x[0-9a-f]{64})\n(?=[\s\S])/u;
const validHash = value => typeof value === 'string' && hashPattern.test(value);

export function replyPrefix(hash) {
  if (!validHash(hash)) throw Error('Choose an original post with a lowercase transaction hash.');
  return '↳ ' + hash + '\n';
}

export function encodeReply(hash, body) {
  const prefix = replyPrefix(hash);
  if (typeof body !== 'string' || !body.length) throw Error('Enter a reply.');
  if (/[\uD800-\uDFFF]/u.test(body)) throw Error('The reply contains invalid Unicode.');
  const text = prefix + body;
  if (Array.from(text).length > 420) throw Error('A public reply can contain up to 351 characters plus the post reference.');
  return text;
}

function chronological(a, b) {
  return a.height - b.height || a.index - b.index;
}

// Supply the complete verified items for ONE canonical head. Rebuild on head
// changes before applying user filters. The index itself does no RPC or proof work.
export function threadIndex(items) {
  // The capsule verifier omits kind. The live reader labels the same records 'post'.
  const originals = items.filter(({post}) => post.kind === undefined || post.kind === 'post');
  const byHash = new Map(), groups = new Map();
  for (const {post, height, index} of originals) {
    if (!validHash(post.hash) || typeof post.body !== 'string' ||
        !Number.isSafeInteger(height) || height < 0 || !Number.isSafeInteger(index) || index < 0) {
      throw Error('Invalid publication identity or position in the thread feed.');
    }
  }
  for (const item of originals.sort(chronological)) {
    const {hash, body} = item.post;
    if (byHash.has(hash)) throw Error('Duplicate publication in the thread feed.');
    const match = reference.exec(body);
    const earlier = match && byHash.get(match[1]);
    // A tie cannot establish ordering. Leave the full text visible for
    // self-references, missing parents and references to later publications.
    const parent = earlier && chronological(earlier.item, item) < 0 ? match[1] : null;
    const root = parent ? earlier.root : hash;
    const entry = {item, text:parent ? body.slice(match[0].length) : body, parent, root, replies:[]};
    byHash.set(hash, entry);
    if (parent) earlier.replies.push(hash);
    else groups.set(root, []);
    groups.get(root).push(entry);
  }
  const threads = Array.from(groups.values()).sort((a,b) => chronological(b.at(-1).item, a.at(-1).item));
  return {byHash, threads};
}
