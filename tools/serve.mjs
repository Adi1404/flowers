// Tiny local server for testing and for the studio on this laptop:
//   node tools/serve.mjs [port]
// Serves the project folder (never private/ or dot-folders), no caching, and
// accepts PUT /data/vault.json from the studio on this same address, so the
// studio can save to disk without GitHub. Listens on 127.0.0.1 only.
import { createServer } from 'node:http';
import { readFile, writeFile, rename, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = Number(process.argv[2] || process.env.PORT || 5178);
const VAULT = join(ROOT, 'data', 'vault.json');
const ORIGINS = new Set([`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`]);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

const send = (res, code, text) => { res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end(text); };

function looksLikeVault(v) {
  return v && v.v === 1 && Array.isArray(v.locks) && v.locks.length > 0 && typeof v.iv === 'string' && typeof v.data === 'string' && v.kdf?.iterations > 0;
}

async function saveVault(req, res) {
  if (!ORIGINS.has(req.headers.origin || '')) return send(res, 403, 'Only the studio on this address can save.');
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 8 * 1024 * 1024) return send(res, 413, 'Too large');
  }
  let v;
  try { v = JSON.parse(body); } catch { return send(res, 400, 'Not JSON'); }
  if (!looksLikeVault(v)) return send(res, 400, 'That is not a vault');
  const tmp = `${VAULT}.tmp`;
  await writeFile(tmp, JSON.stringify(v) + '\n');
  await rename(tmp, VAULT);
  console.log(`vault saved (${body.length} bytes)`);
  return send(res, 200, 'saved');
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let path = decodeURIComponent(url.pathname);
    if (req.method === 'PUT' && path === '/data/vault.json') return await saveVault(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    if (/^\/(private|tools)(\/|$)/.test(path) || /(^|\/)\./.test(path)) return send(res, 404, 'Not found');
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(ROOT, path));
    if (file !== ROOT && !file.startsWith(ROOT + sep)) return send(res, 404, 'Not found');
    const info = await stat(file);
    if (info.isDirectory()) {
      res.writeHead(301, { Location: `${url.pathname}/` });
      return res.end();
    }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
  } catch (e) {
    send(res, e.code === 'ENOENT' ? 404 : 500, e.code === 'ENOENT' ? 'Not found' : 'Error');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`flowers: http://localhost:${PORT}/  studio: http://localhost:${PORT}/studio/`));
