// Run from one Sites project root: node /path/to/build-worker.mjs [cawmmunity.tech|cawmmunity.codes]
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const types = new Map([
  ['html', 'text/html; charset=utf-8'],
  ['css', 'text/css; charset=utf-8'],
  ['js', 'text/javascript; charset=utf-8'],
  ['txt', 'text/plain; charset=utf-8'],
  ['json', 'application/json; charset=utf-8'],
  ['svg', 'image/svg+xml'],
  ['webp', 'image/webp'],
  ['mp3', 'audio/mpeg'],
  ['woff2', 'font/woff2'],
]);

function read(path) {
  if (!lstatSync(path).isFile()) throw new Error('Expected regular file ' + path);
  return readFileSync(path);
}

function output(folder, name, bytes) {
  if (!lstatSync(folder, { throwIfNoEntry: false })) mkdirSync(folder);
  if (!lstatSync(folder).isDirectory()) throw new Error('Expected directory ' + folder);
  const path = join(folder, name);
  const existing = lstatSync(path, { throwIfNoEntry: false });
  if (existing && !existing.isFile()) throw new Error('Expected regular output ' + path);
  writeFileSync(path, bytes);
}

const manifest = read('.openai/hosting.json');
JSON.parse(manifest.toString());
if (!lstatSync('public').isDirectory()) throw new Error('Expected a public directory');
const index = read('public/index.html');
const canonical = index.toString().match(/<link\b(?=[^>]*\srel\s*=\s*["']canonical["'])[^>]*\shref\s*=\s*["']https:\/\/([^/]+)\/?["']/i)?.[1];
const apex = process.argv[2] ?? canonical;
if (process.argv.length > 3 || !['cawmmunity.tech', 'cawmmunity.codes'].includes(apex) || (canonical && canonical !== apex)) {
  throw new Error('Expected a CAW apex domain matching the index canonical link');
}

const entries = readdirSync('public').sort().map(name => {
  const extension = name.split('.').at(-1);
  if (!/^[a-z0-9_-][a-z0-9._-]*\.[a-z0-9]+$/i.test(name) || !types.has(extension)) {
    throw new Error('Unexpected public entry ' + name);
  }
  const bytes = name === 'index.html' ? index : read(join('public', name));
  return ['/' + name, [types.get(extension), bytes.toString('base64')]];
});

// Only the public project owns the Journal database. The guide stays static.
const shared = apex === 'cawmmunity.tech' && JSON.parse(manifest.toString()).d1 === 'DB';
const worker = `${shared ? read('flock-api.mjs').toString().replace('export async function flockAPI','async function flockAPI') : ''}
const apex = ${JSON.stringify(apex)};
const files = new Map(${JSON.stringify(entries)});
export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.host === 'www.' + apex) {
      // Keep the entire authority fixed even when the requested path starts with //.
      return new Response(null, { status: 308, headers: {
        'Location': 'https://' + apex + url.pathname + url.search,
        'Cache-Control': 'public, max-age=300',
      } });
    }
    ${shared ? "if (url.pathname.startsWith('/api/')) return flockAPI(request, env.DB);" : ''}
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    const entry = files.get(path) ?? files.get(path + '.html');
    if (!entry) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    const [type, base64] = entry;
    const headers = {
      'Content-Type': type,
      'Cache-Control': type.startsWith('image/') ? 'public, max-age=300' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    };
    if (request.method === 'HEAD') return new Response(null, { headers });
    const binary = atob(base64);
    const body = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) body[i] = binary.charCodeAt(i);
    return new Response(body, { headers });
  },
};
`;
if (!lstatSync('dist', { throwIfNoEntry: false })) mkdirSync('dist');
if (!lstatSync('dist').isDirectory()) throw new Error('Expected a dist directory');
output('dist/server', 'index.js', worker);
output('dist/.openai', 'hosting.json', manifest);
if (shared) {
  for (const file of readdirSync('drizzle').sort()) {
    if (!/^\d+_[a-z_]+\.sql$/.test(file)) throw Error('Unexpected migration');
    output('dist/drizzle', file, read(join('drizzle', file)));
  }
}
console.log('Built', apex, entries.length, 'files in', Buffer.byteLength(worker), 'worker bytes');
