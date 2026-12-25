import test from 'node:test';
import assert from 'node:assert/strict';
import { checkVersion } from '../scripts/check-version.mjs';

function check(version, tags = [], previous = '2.3.1') {
  const lock = {version, packages:{'':{version}}};
  checkVersion(version, lock, '## v' + version + ' · 待发布\n## v' + previous, tags);
}

test('product versions advance numerically and internal tags are independent', () => {
  check('2.3.2', ['v2.3.1','v20261022-plain3']);
  check('2.4.0', ['v2.3.9','v2.4.0-rc.1']);
  check('2.10.0', ['v2.9.0'], '2.9.0');
  check('3.0.0', ['v2.15.8']);
});

test('rejects reused releases, invalid versions, stale locks and stale release notes', () => {
  assert.throws(() => check('2.3.2', ['v2.3.2']), /GitHub/);
  assert.throws(() => check('2.4.0', ['v2.5.0']), /GitHub/);
  assert.throws(() => check('2.4.0', [], '2.4.0'), /重复/);
  assert.throws(() => check('2.03.2'), /三段/);
  assert.throws(() => checkVersion('2.4.0', {version:'2.4.0',packages:{'':{version:'2.3.1'}}}, '## v2.4.0'), /lock/);
  assert.throws(() => checkVersion('2.4.0', {version:'2.4.0',packages:{'':{version:'2.4.0'}}}, '## v2.3.1'), /CHANGELOG/);
});
