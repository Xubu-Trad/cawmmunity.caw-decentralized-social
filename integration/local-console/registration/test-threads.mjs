import assert from 'node:assert/strict';
import {replyPrefix, encodeReply, threadIndex} from './threads.mjs';

const hash = n => '0x' + n.toString(16).padStart(64,'0');
const item = (n, body, height=n, index=0, kind=undefined) => Object.freeze({
  post:Object.freeze({hash:hash(n), body, name:'writer'+n, kind}), height, index
});
const prefix = replyPrefix(hash(10));
assert.equal(prefix, '↳ 0x'+'0'.repeat(63)+'a\n');
assert.equal(Array.from(prefix).length, 69);
assert.equal(Array.from(encodeReply(hash(10),'x'.repeat(350))).length,419);
const boundary = encodeReply(hash(10), '🪶'.repeat(351));
assert.equal(Array.from(boundary).length, 420);
assert.throws(() => encodeReply(hash(10), '🪶'.repeat(351)+'x'), /351/);
assert.throws(() => encodeReply(hash(10), 'e\u0301'.repeat(176)), /351/);
for(const body of ['שלום', 'é', 'e\u0301', '🧑‍🌾', 'https://example.org/'+'x'.repeat(330)]) {
  assert.equal(encodeReply(hash(10),body),prefix+body);
}
for (const body of [null, 1, '', '\uD800', '\uDFFF']) assert.throws(() => encodeReply(hash(10), body));
for (const id of [null, [hash(1)], hash(10).replace('a','A'), hash(1)+'\n', hash(2).slice(2)]) {
  assert.throws(() => replyPrefix(id));
}

const root = item(10,'first');
const earlier = item(11,encodeReply(hash(10),'second'),10,1,'post');
const later = item(12,encodeReply(hash(11),'nested\nreply'),10,3);
const sibling = item(13,encodeReply(hash(10),'sibling'),10,2);
const independent = item(14,'new root');
const latest = item(15,encodeReply(hash(12),'latest'));
const feed = Object.freeze([latest, later, independent, root, sibling, earlier]);
const {threads, byHash} = threadIndex(feed);
assert.deepEqual(threads.map(t=>t.map(e=>e.item)), [[root,earlier,sibling,later,latest],[independent]]);
assert.deepEqual(byHash.get(hash(10)).replies,[hash(11),hash(13)]);
assert.deepEqual(byHash.get(hash(12)), {item:later,text:'nested\nreply',parent:hash(11),root:hash(10),replies:[hash(15)]});
assert.deepEqual(byHash.get(hash(15)).replies,[]);
assert.equal(feed[0], latest);
assert.deepEqual(threadIndex([]).threads,[]);
assert.throws(() => threadIndex([root,root]), /Duplicate/);
assert.throws(() => threadIndex([item(1,'invalid',NaN)]), /position/);

function unlinked(post, others=[]) {
  const entry = threadIndex([post,...others]).byHash.get(post.post.hash);
  assert.equal(entry.parent,null);
  assert.equal(entry.text,post.post.body);
  assert.equal(entry.root,post.post.hash);
}
for (const text of [prefix,' '+prefix+'x',prefix.replace('\n','\r\n')+'x',prefix.replace('a','A')+'x']) {
  unlinked(item(20,text),[root]);
}
const recaw = item(18, earlier.post.body, 18, 0, 'recaw');
assert.equal(threadIndex([recaw,root]).byHash.has(hash(18)),false);
assert.equal(threadIndex([item(19,'other action',19,0,'like')]).byHash.size,0);
unlinked(item(20,encodeReply(hash(18),'to a reCAW')),[recaw,root]);
unlinked(item(20,encodeReply(hash(20),'self')));
unlinked(earlier); // Parent lost on a competing branch.
unlinked(earlier,[item(10,'first',11)]); // Parent was re-mined later.
unlinked(earlier,[item(10,'first',10,1)]); // Equal transaction positions.
const rebuilt = threadIndex([latest,later,earlier]);
assert.equal(rebuilt.byHash.get(hash(15)).root,hash(11));
assert.equal(byHash.get(hash(15)).root,hash(10));
const a=item(21,encodeReply(hash(22),'forward'));
const b=item(22,encodeReply(hash(21),'backward'));
unlinked(a,[b]);
assert.equal(threadIndex([b,a]).byHash.get(hash(22)).parent,hash(21));
console.log('PASS public threads, Unicode limits, transaction order, reorgs and unlinked references.');
