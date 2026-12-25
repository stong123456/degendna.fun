import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

let server, site;
before(async () => {
  server = spawn(process.execPath, ['--import', './tests/wallet-fixture.mjs', 'server.mjs'], {
    env: {PORT:'0', HOST:'127.0.0.1', BSCSCAN_API_KEY:'fixture', LEADERBOARD_PATH:'tests/empty-board.json'},
    stdio: ['ignore', 'pipe', 'inherit']
  });
  const [line] = await once(server.stdout, 'data', {signal:AbortSignal.timeout(10000)});
  site = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
});
after(() => server?.kill());

test('retired collectible endpoints and templates are absent', async () => {
  const health = await (await fetch(site + '/api/health')).json();
  assert.equal(health.ok, true);
  assert.equal('nftClaims' in health.integrations, false);
  for (const url of ['/api/nft/claim','/api/nft/image/example.svg','/api/nft/metadata/example','/nft-templates/common.png']) {
    const response = await fetch(site + url, {method: url.endsWith('/claim') ? 'POST' : 'GET'});
    assert.equal(response.status, 404, url);
  }
});

test('wallet report retains fungible samples across both providers without collectible queries or fields', async () => {
  const address = '0x' + '1'.repeat(40);
  const response = await fetch(site + '/api/analyze?address=' + address);
  const report = await response.json();
  assert.equal(response.status, 200, report.error);
  assert.equal(report.address, address);
  assert.ok(Number.isFinite(report.scores.degen));
  assert.deepEqual(new Set(report.chains.map(c => c.source)), new Set(['Blockscout','Etherscan V2']));
  for (const chain of report.chains) {
    assert.equal(chain.ok, true);
    assert.deepEqual(chain.errors, []);
    assert.equal(chain.tokenTransferCount, 1);
  }
  assert.equal(report.metrics.transferCount, report.chains.length);
  assert.doesNotMatch(JSON.stringify(report), /nft|erc-721|erc-1155|sepolia/i);
});
