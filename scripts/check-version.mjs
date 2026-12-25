import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parts(value) {
  if (typeof value !== 'string' || !stable.test(value)) throw Error('需要三段式正式版本号');
  return value.split('.').map(BigInt);
}

function newer(candidate, previous) {
  const a = parts(candidate), b = parts(previous);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

export function checkVersion(version, lock, changelog, tags = []) {
  parts(version);
  if (version !== lock.version || version !== lock.packages?.['']?.version) {
    throw Error('package.json 和 package-lock.json 版本不一致');
  }
  const entries = [...changelog.matchAll(/^## v(\S+)/gm)].map(m => m[1]);
  if (entries[0] !== version) throw Error('CHANGELOG.md 首条记录应为 v' + version);
  for (const [i, entry] of entries.entries()) {
    if (i && !newer(entries[i-1], entry)) throw Error('版本记录需从新到旧排列，不得重复');
  }
  for (const tag of tags) {
    if (tag.startsWith('v') && stable.test(tag.slice(1)) && !newer(version, tag.slice(1))) {
      throw Error('GitHub 已有 ' + tag + '，新版本必须高于所有正式标签');
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
  const {version} = JSON.parse(read('package.json'));
  const lock = JSON.parse(read('package-lock.json'));
  const log = read('CHANGELOG.md');
  const release = process.argv.includes('--release');
  try {
    const tags = release ? execFileSync('git', [
      'ls-remote', '--exit-code', '--refs', '--tags',
      'https://github.com/stong123456/degendna.fun.git', 'refs/tags/v*'
    ], {encoding:'utf8', timeout:30000}).trim().split(/\r?\n/).map(r => r.split('refs/tags/')[1]) : [];
    checkVersion(version, lock, log, tags);
    console.log('DegenDNA v' + version + (release ? ' · 新版编号可用' : ' · 版本记录一致'));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
