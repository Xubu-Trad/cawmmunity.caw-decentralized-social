// Offline integration host for test-flock-browser.py. This file stays outside public/.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

// Use production SQL and its migration. Only the D1 result wrappers are simulated.
export function testDatabase() {
  const sqlite = new DatabaseSync(':memory:');
  const migrations = new URL('./drizzle/', import.meta.url);
  for (const file of readdirSync(migrations).filter(name=>name.endsWith('.sql')).sort())
    sqlite.exec(readFileSync(new URL(file, migrations), 'utf8'));
  return {
    close: () => sqlite.close(),
    batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results=statements.map(statement=>statement.run());
        sqlite.exec('COMMIT');
        return results;
      } catch(error) { sqlite.exec('ROLLBACK'); throw error; }
    },
    prepare(sql) {
      const query = sqlite.prepare(sql);
      return {
        bind: (...args) => ({
          first: () => query.get(...args) ?? null,
          all: () => ({results: query.all(...args)}),
          run: () => ({meta: query.run(...args)}),
        }),
      };
    },
  };
}

function buildWorker() {
  const cwd = mkdtempSync(join(tmpdir(), 'caw-flock-'));
  try {
    mkdirSync(join(cwd, '.openai'));
    writeFileSync(join(cwd, '.openai/hosting.json'), '{"version":1,"d1":"DB"}\n');
    cpSync(new URL('./flock-api.mjs', import.meta.url), join(cwd, 'flock-api.mjs'));
    cpSync(new URL('./drizzle/', import.meta.url), join(cwd, 'drizzle'), {recursive:true});
    cpSync(new URL('./dist/cawmmunity.tech/', import.meta.url), join(cwd, 'public'), {recursive:true});
    const builder = fileURLToPath(new URL('./build-worker.mjs', import.meta.url));
    execFileSync(process.execPath, [builder, 'cawmmunity.tech'], {cwd, stdio:'pipe'});
    const bytes = readFileSync(join(cwd, 'dist/server/index.js'));
    return import('data:text/javascript;base64,' + bytes.toString('base64'));
  } finally {
    rmSync(cwd, {recursive:true, force:true});
  }
}

if (import.meta.main && process.argv[2] === '--serve') {
  const {default: worker} = await buildWorker();
  const db = testDatabase();
  const visitors = new Map([['amber', 'local-test-amber'], ['indigo', 'local-test-indigo']]);
  let origin;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      if (url.origin !== origin || req.headers.host !== url.host) {
        res.writeHead(400).end();
        return;
      }
      // The browser supplies just a fixture label. The host supplies the mock site ID.
      const visitor = visitors.get(req.headers['x-test-visitor']);
      const headers = new Headers();
      if (visitor) headers.set('oai-authenticated-user-id', visitor);
      for (const key of ['origin', 'content-type', 'content-length']) {
        if (req.headers[key]) headers.set(key, req.headers[key]);
      }
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = new Request(url, {method:req.method, headers,
        body:chunks.length ? Buffer.concat(chunks) : undefined});
      const response = await worker.fetch(request, {DB:db});
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (error) {
      console.error(error.message);
      res.writeHead(500).end();
    }
  });
  server.listen(0, '127.0.0.1', () => {
    origin = 'http://127.0.0.1:' + server.address().port;
    console.log(origin);
  });
  // Closing the parent pipe stops the test and discards all rows.
  process.stdin.on('end', () => server.close(() => db.close())).resume();
}
