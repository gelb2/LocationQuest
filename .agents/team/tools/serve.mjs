// Serves $LQ_ROOT/public on $LQ_MAP_PORT for the capture tools.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
const root = process.env.LQ_ROOT + '/public', types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
// The app answers this for a visitor without a session.
createServer((q, r) => { if (q.url.startsWith('/api/me/')) return r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const f = join(root, normalize(decodeURIComponent(q.url.split('?')[0])));
  try { const s = statSync(f); r.writeHead(200, { 'Content-Type': types[extname(f)] ?? 'application/octet-stream', 'Content-Length': s.size }); createReadStream(f).pipe(r); } catch { r.writeHead(404).end(); } }).listen(Number(process.env.LQ_MAP_PORT), '127.0.0.1');
