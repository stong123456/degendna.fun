import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { serveStatic } from '../static-files.mjs';

const server = createServer((req,res) => serveStatic(req,res,new URL(req.url, 'http://localhost')));
let base;
before(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());

test('the checked-in web manifest matches the served bytes, including compressed files', async () => {
  const response = await fetch(base + '/release/manifest.json');
  assert.equal(response.headers.get('cache-control'),'no-cache');
  const {files, releaseId, ...metadata} = await response.json();
  const hash = b => createHash('sha256').update(b).digest('hex');
  assert.equal(hash(JSON.stringify({...metadata,files})),releaseId);
  assert.equal(metadata.mode,'web');
  assert.equal(metadata.productVersion,JSON.parse(await readFile('package.json','utf8')).version);
  for (const file of files) {
    const result = await fetch(base + file.path, {headers:{'accept-encoding':'gzip'}});
    assert.equal(result.status,200,file.path);
    const body = Buffer.from(await result.arrayBuffer());
    assert.equal(body.length,file.bytes,file.path);
    assert.equal(hash(body),file.sha256,file.path);
  }
});

test('static files negotiate gzip, handle HEAD and revalidate across encodings', async () => {
  const url = base + '/mental-lab/src/app.js';
  const gz = await fetch(url,{headers:{'accept-encoding':'br, gzip;q=0.5'}});
  assert.equal(gz.headers.get('content-encoding'),'gzip');
  assert.equal(gz.headers.get('vary'),'Accept-Encoding');
  assert.equal(await gz.text(),await readFile('public/mental-lab/src/app.js','utf8'));
  const tag = gz.headers.get('etag');
  assert.ok(tag);
  const cached = await fetch(url,{headers:{'if-none-match':'"other", '+tag,'accept-encoding':'identity'}});
  assert.equal(cached.status,304);
  assert.equal(await cached.text(),'');
  const head = await fetch(url,{method:'HEAD',headers:{'accept-encoding':'gzip;q=0.0'}});
  assert.equal(head.headers.get('content-encoding'),null);
  assert.ok(Number(head.headers.get('content-length'))>0);
  assert.equal(await head.text(),'');
});

test('missing assets are real 404s, callback is uncached, and Xiaojing relative paths resolve', async () => {
  for (const path of ['/missing.js','/release/missing.json','/assets/unknown.png','/missing']) {
    const r = await fetch(base+path);
    assert.equal(r.status,404);
    assert.equal(await r.text(),'Not found');
  }
  const callback = await fetch(base+'/auth/callback.html');
  assert.equal(callback.headers.get('cache-control'),'no-store');
  assert.equal(callback.headers.get('etag'),null);
  const xj = await fetch(base+'/xiaojing?theme=night');
  assert.equal(xj.url,base+'/xiaojing/?theme=night');
  assert.equal(xj.headers.get('cache-control'),'no-cache');
  const script = (await xj.text()).match(/src="(\.\/assets\/[^"]+.js)"/)[1];
  const asset = await fetch(new URL(script,xj.url));
  assert.equal(asset.headers.get('cache-control'),'public, max-age=31536000, immutable');
  assert.match(asset.headers.get('content-type'),/^text\/javascript/);
  assert.equal((await fetch(base+'/',{method:'POST'})).status,405);
});
