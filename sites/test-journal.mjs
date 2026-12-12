// Run from either the public review branch or the full local app checkout.
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const file = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(file(path), 'utf8');
const app = 'integration/local-console/registration/';
const data = runInNewContext(read('sites/journal.js') + '\nJSON.stringify(journalData())');
const {posts, thread, receiver, chapters} = JSON.parse(data);

const fixture = JSON.parse(read('public/fixtures.json'));
assert.deepEqual(posts, fixture.posts.map(({id, author, text}) => ({id, author, text})));
const saved = JSON.parse(read(app + 'samples/signed-receiver-feed/result.json'));
const accounts = ['0x70997970C51812dc3A010C7d01b50e0d17dc79C8', '0x90F79bf6EB2c4f870365E785982E1f101E93b906'];
assert.deepEqual(saved.sourceOfflineBrowserCards, receiver.map(({author, text, hash, payouts}) =>
  [author + '\n' + text, hash, 'Current payouts',
    ...payouts.map((n, i) => n + '.0 CAW · ' + accounts[i])].join('\n\n')));
assert.equal(receiver[1].text.length, 420);

const topics = Object.values(chapters).flat();
const ids = topics.map(([, id]) => id);
assert.equal(Object.keys(chapters).length, 5);
assert.equal(topics.length, 29);
assert.equal(new Set(ids).size, topics.length);
const routes = new Set(['theme', 'architecture', '#journal', '#journal/thread', '#journal/receiver',
  '#journal/following', '#journal/threads', '#journal/profile',
  ...ids.map(id => '#boards/' + id), ...[...posts, ...thread, ...receiver].flatMap(post =>
    ['#journal/' + post.id, '#journal/author/' + post.author])]);
const home = read('sites/tech/index.html');
assert.ok(read('sites/codes/index.html').includes('id="architecture"'));
for (const [code, id, title, copy, target, label] of topics) {
  assert.ok(code && title && copy && label, id + ' needs a complete topic');
  assert.ok(routes.has(target) || (target.startsWith('#') && home.includes('id="' + target.slice(1) + '"')),
    id + ' links to an unknown route');
}
console.log('PASS · four simulation posts, both saved cards and all 29 public topic destinations');

// The two app sources below exist in the newer local checkout only.
if (existsSync(file(app + 'boards.mjs')) && existsSync(file(app + 'test-social-browser.py'))) {
  const module = read(app + 'boards.mjs');
  const directory = module.match(/const chapters = \[[\s\S]*?\n\];/);
  assert.ok(directory, 'Update the check to match the app’s directory format');
  const sections = JSON.parse(runInNewContext(directory[0] + '\nJSON.stringify(chapters)'));
  const keys = rows => rows.map(row => row.slice(0, 3));
  assert.deepEqual(sections.map(([name, , rows]) => [name, keys(rows)]),
    Object.entries(chapters).map(([name, rows]) => [name, keys(rows)]));
  const script = read(app + 'test-social-browser.py');
  const names = [...script.matchAll(/participant\(browser,'(\w+)',\d+\)/g)].map(m => m[1]);
  assert.deepEqual(thread.map(p => p.author), [names[0], names[1], names[0]]);
  let previous = -1;
  for (const {text} of thread) {
    const at = script.indexOf("'" + text + "'");
    assert.ok(at > previous, 'Missing or out-of-order message in the scripted conversation');
    previous = at;
  }
  console.log('PASS · topic names, short codes, order, authors and replies match the local app');
} else {
  console.log('SKIP · the newer local app sources are required to compare its directory and test conversation');
}
