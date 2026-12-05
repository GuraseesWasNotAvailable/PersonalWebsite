// Local preview of public/. Sends the same security headers the live site sends.
// Usage: npm run dev   (then open http://127.0.0.1:4321)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../public', import.meta.url)));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.avif': 'image/avif', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

// Headers from the "/*" block of public/_headers, a Cloudflare file. GitHub Pages, which serves gurasees.com, sends no
// headers of the site's own, so without the file the preview sends none either and the pages carry their policy themselves.
function siteHeaders() {
  const out = {};
  if (!existsSync(join(ROOT, '_headers'))) return out;
  let on = false;
  for (const line of readFileSync(join(ROOT, '_headers'), 'utf8').split(/\r?\n/)) {
    if (/^\S/.test(line)) on = line.trim() === '/*';
    else if (on && line.includes(':')) { const i = line.indexOf(':'); out[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
  }
  return out;
}

export function serve(port = 4321, host = '127.0.0.1') {
  const headers = siteHeaders();
  const server = createServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path.endsWith('/')) path += 'index.html';
      let file = normalize(join(ROOT, path));
      if (file !== ROOT && !file.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
      let status = 200;
      const found = await stat(file).then(s => s.isFile(), () => false);
      if (!found) { file = join(ROOT, '404.html'); status = 404; }
      const body = await readFile(file);
      res.writeHead(status, { ...headers, 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch (e) {
      res.writeHead(500).end();
    }
  });
  return new Promise((ok, fail) => { server.once('error', fail); server.listen(port, host, () => ok(server)); });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 4321);
  await serve(port);
  console.log(`gurasees.com preview at http://127.0.0.1:${port}  (Ctrl+C to stop)`);
}
