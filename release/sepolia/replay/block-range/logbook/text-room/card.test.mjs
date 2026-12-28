import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
const html = read('quiet.html')
const procedure = read('../WITNESS-DAY.md')
const words = ['STOP', 'PAUSE', 'WAIT', 'AGAIN', 'READY', 'DONE', 'CHECK']
const languages = ['en', 'ja', 'es', 'pt', 'zh', 'ko', 'fa', 'ar']

test('a single local document, no application or communication channel', () => {
  assert.match(html, /default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'none'/)
  const allowed = new Set('html head meta title style body main header span h1 small p strong b details summary article h2 code aside'.split(' '))
  for (const [, tag] of html.matchAll(/<\/?([a-z][\w-]*)\b/ig)) assert.ok(allowed.has(tag), tag)
  assert.doesNotMatch(html, /\b(?:on\w+|src\w*|href|action|contenteditable|popover|ping)\s*=|@import|url\s*\(|https?:|javascript:|http-equiv="refresh"/i)
  assert.equal((html.match(/<style>/g) || []).length, 1)
})

test('every language has the same seven unambiguous cues, in the same order', () => {
  const groups = [...html.matchAll(/<details name="language" lang="(\w+)" dir="(rtl|ltr)">([\s\S]*?)<\/article>/g)]
  assert.deepEqual(groups.map(g => g[1]), languages)
  for (const [, lang, dir, body] of groups) {
    assert.equal(dir, ['ar', 'fa'].includes(lang) ? 'rtl' : 'ltr')
    assert.ok(body.includes('<p class="rule">'))
    assert.equal(body.split('name="cue-' + lang + '"').length, 8)
    assert.deepEqual([...body.matchAll(/<summary><code lang="en" dir="ltr">(\w+)<\/code> [^<]+<\/summary>/g)].map(m => m[1]), words)
    assert.deepEqual([...body.matchAll(/<aside><code aria-hidden="true" dir="ltr">(\w+)<\/code><p>[^<]+<\/p>/g)].map(m => m[1]), words)
  }
  assert.doesNotMatch(html, /\b(GO|PROCEED|APPROVE)\b/)
})

test('consent and continuous observation remain mandatory', () => {
  assert.match(procedure, /each person's explicit agreement/)
  assert.match(procedure, /Never backfill a missed event/)
  assert.match(procedure, /Only after the stop is confirmed and its uncertainty interval has passed/)
  assert.match(procedure, /text-room\/README.md/)
  assert.match(read('README.md'), /No word, silence or delivery indicator authorizes an operation/)
})

test('all 24 command blocks match the reviewed 40c0bff procedure after LF normalization', () => {
  const blocks = procedure.match(/~~~[\s\S]*?~~~/g)
  assert.equal(blocks.length, 24)
  assert.equal(createHash('sha256').update(blocks.join('\n')).digest('hex'),
    '0747152eb64e5c725027e871434ad5634a14e3f468d4acc37a70cbd589c50d4e')
})
