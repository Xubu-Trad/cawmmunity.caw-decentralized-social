// Offline test. Each project gets a temporary root and all requests stay inside Node.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const builder = fileURLToPath(new URL('build-worker.mjs', import.meta.url));
for (const domain of ['cawmmunity.tech', 'cawmmunity.codes']) {
  test('worker for ' + domain, async t => {
    const cwd = mkdtempSync(join(tmpdir(), 'caw-sites-'));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const build = (...args) => execFileSync(process.execPath, [builder, ...args], { cwd, stdio: 'pipe' });
    const manifest = '{"version":1}\n';
    mkdirSync(join(cwd, '.openai'));
    writeFileSync(join(cwd, '.openai/hosting.json'), manifest);
    mkdirSync(join(cwd, 'public'));
    const home = '<link rel="canonical" href="https://' + domain + '/">A Hunter’s Dream';
    const files = [
      ['index.html', home, 'text/html'],
      ['guide.html', 'Guide', 'text/html'],
      ['art.webp', Buffer.from([82, 73, 70, 70, 0, 128, 255]), 'image/webp'],
      ['calls.mp3', Buffer.from([73, 68, 51]), 'audio/mpeg'],
      ['mark.svg', '<svg/>', 'image/svg+xml'],
      ['theme.css', 'body {}', 'text/css'],
      ['tools.js', 'void 0', 'text/javascript'],
      ['robots.txt', '', 'text/plain'],
      ['audit.json', '{}', 'application/json'],
    ];
    for (const [name, bytes] of files) writeFileSync(join(cwd, 'public', name), bytes);
    assert.throws(() => build(domain === 'cawmmunity.tech' ? 'cawmmunity.codes' : 'cawmmunity.tech'));
    build();
    const entry = join(cwd, 'dist/server/index.js');
    const auto = readFileSync(entry);
    build(domain);
    assert.deepEqual(readFileSync(entry), auto);
    assert.equal(readFileSync(join(cwd, 'dist/.openai/hosting.json'), 'utf8'), manifest);
    // Load from bytes so the worker must run independently of files in its project.
    const { default: app } = await import('data:text/javascript;base64,' + auto.toString('base64'));
    const request = (host, path, method = 'GET') => app.fetch(new Request('https://' + host + path, { method }));

    for (const host of [domain, 'preview.example', 'www.' + domain + '.example', 'www.' + domain + ':8443']) {
      const response = await request(host, '/?view=home');
      assert.equal(response.status, 200);
      assert.equal(await response.text(), home);
    }
    for (const [name, bytes, mime] of files) {
      const response = await request(domain, '/' + name);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Content-Type').split(';')[0], mime);
      assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(bytes));
    }
    assert.equal(await (await request(domain, '/guide')).text(), 'Guide');
    const head = await request(domain, '/guide', 'HEAD');
    assert.equal(head.status, 200);
    assert.equal(head.body, null);
    assert.equal((await request(domain, '/.openai/hosting.json')).status, 404);
    assert.equal((await request(domain, '/', 'POST')).status, 405);
    for (const path of ['/', '/guide?mode=a%20b&mode=x', '//elsewhere.example/path?next=https://example.com', '/%2F%2Fexample.com/%5c?i=%0D%0A']) {
      const response = await request('www.' + domain, path);
      assert.equal(response.status, 308);
      const target = response.headers.get('Location');
      assert.equal(target, 'https://' + domain + path);
      assert.equal(new URL(target).host, domain);
    }
  });
}
