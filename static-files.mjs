import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./public/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function acceptsGzip(header = '') {
  return header.split(',').some(part => {
    const match = /^gzip(?:\s*;\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?))?$/i.exec(part.trim());
    return match && Number(match[1] ?? 1) > 0;
  });
}

export async function serveStatic(req, res, url) {
  const { pathname } = url;
  const fail = (status, text, extra = {}) => {
    res.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', ...extra });
    res.end(text);
  };
  if (!['GET', 'HEAD'].includes(req.method)) return fail(405, 'Method not allowed', { allow: 'GET, HEAD' });
  // Vite uses relative asset paths. Preserve the theme when normalizing the directory URL.
  if (pathname === '/xiaojing') {
    res.writeHead(308, { location: '/xiaojing/' + url.search });
    return res.end();
  }
  const path = pathname.endsWith('/') ? pathname + 'index.html' : pathname;
  const target = resolve(root, '.' + path);
  if (!target.startsWith(root)) return fail(403, 'Forbidden');

  try {
    const info = await stat(target, { bigint: true });
    if (!info.isFile()) return fail(404, 'Not found');
    const ext = extname(target);
    const canCompress = info.size >= 1024n && ['.html', '.css', '.js', '.json', '.svg'].includes(ext);
    const compress = canCompress && acceptsGzip(req.headers['accept-encoding']);
    const headers = { 'content-type': types[ext] || 'application/octet-stream' };
    if (canCompress) headers.vary = 'Accept-Encoding';
    if (pathname.startsWith('/auth/')) {
      headers['cache-control'] = 'no-store';
    } else {
      // Shared weak validator for the plain and gzip representations. Always
      // revalidate unversioned code and manifests together after deployment.
      const tag = '"' + info.size + '-' + info.mtimeNs + '-' + info.ino + '"';
      headers.etag = 'W/' + tag;
      const bundled = /^\/xiaojing\/assets\/[\w-]+-[\w-]{8}\.(js|css)$/.test(pathname);
      headers['cache-control'] = bundled ? 'public, max-age=31536000, immutable'
        : ['.png', '.ico'].includes(ext) ? 'public, max-age=3600' : 'no-cache';
      const candidates = (req.headers['if-none-match'] || '').split(',');
      if (candidates.some(item => item.trim() === '*' || item.trim().replace(/^W\//, '') === tag)) {
        res.writeHead(304, headers);
        return res.end();
      }
    }
    if (compress) headers['content-encoding'] = 'gzip';
    else headers['content-length'] = String(info.size);
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    const file = createReadStream(target);
    if (compress) await pipeline(file, createGzip({ level: 4 }), res);
    else await pipeline(file, res);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    if (['ENOENT', 'ENOTDIR'].includes(error.code)) return fail(404, 'Not found');
    fail(500, 'Unable to read file');
  }
}
