import test from 'node:test';
import assert from 'node:assert/strict';
import { assessmentMap, assessments } from '../public/mental-lab/src/assessments.js';
import { itemNotes, recallGuide } from '../public/mental-lab/src/question-guide.js';
import { currentState } from '../public/mental-lab/src/current-state.js';
import { minimumAnswers, scoreAssessment } from '../public/mental-lab/src/scoring.js';
import { privateReportText } from '../public/mental-lab/src/report-text.js';
import { REPORT_KEY, validateBackup } from '../public/mental-lab/src/privacy.js';

const modules = assessments.filter(a => !a.safetyOnly);

test('all recall guides and item explanations remain optional and outside saved evidence', () => {
  assert.equal(Object.keys(itemNotes).length, 161);
  assert.equal(new Set(Object.values(recallGuide)).size, modules.length);
  for (const module of modules) {
    assert.ok(recallGuide[module.id]);
    const report = scoreAssessment(module, Object.fromEntries(module.items.map(i => [i.id, 1])));
    const json = JSON.stringify(report);
    for (const item of module.items) {
      assert.ok(item.observes && item.observes !== item.text);
      assert.ok(!json.includes(item.observes));
    }
  }
});

test('all groups use the same minimum valid response rule, regardless of skips', () => {
  for (const module of modules) for (const domain of module.domains) {
    const n = Math.max(3, Math.ceil(domain.items.length * .75));
    assert.equal(minimumAnswers(domain.items.length), n);
    for (const count of [n - 1, n]) {
      const answers = Object.fromEntries(domain.items.map((i, j) => [i.id, j < count ? 0 : 'skip']));
      const report = scoreAssessment(module, answers);
      const d = report.domains.find(d => d.key === domain.key);
      assert.equal(d.interpretable, count === n);
      assert.equal(d.infrequent, count);
      assert.equal(report.skipped, domain.items.length - count);
    }
  }
});

test('a focal item quotes a real response and avoids claiming impact from missing context', () => {
  for (const module of modules) {
    const item = module.items.find(i => i.kind === 'burden' && !i.notice);
    const answers = Object.fromEntries(module.items.map(i => [i.id, i === item ? 4 : 0]));
    const state = currentState(scoreAssessment(module, answers));
    assert.equal(state.kind, 'recurring');
    assert.ok(state.description.includes(item.text.replace(/。$/, '')));
    assert.match(state.description, /几乎总是/);
    assert.match(state.description, /无法判断影响/);
  }
});

test('financial notices address the selected behavior, including low frequency and partial answers', () => {
  const cases = {tr41:'生活资金', tr43:'增加风险', tr47:'债务', tr49:'借款', tr50:'实际亏损', tr51:'实际持仓', ls3:'生活资金'};
  for (const [id, phrase] of Object.entries(cases)) {
    const report = scoreAssessment(id === 'ls3' ? assessmentMap.loss : assessmentMap.trading, {[id]: 1});
    const notice = report.notices[0];
    assert.ok(notice.text.includes(phrase));
    assert.deepEqual(notice.evidence.map(i => i.id), [id]);
    assert.equal(currentState(report).kind, 'specific-concern');
    if (id === 'tr43') assert.doesNotMatch(notice.text, /借款|债务/);
    const text = privateReportText(report);
    assert.equal(text.split(notice.text).length, 2);
  }
});

test('explicit support comes before exercises even without frequency coverage', () => {
  for (const context of [{duration:'months'}, {work:'clear'}, {intensity:'distressing'}, {change:'worse'}]) {
    const report = scoreAssessment(assessmentMap.quick, {q1:'skip'}, context);
    assert.match(currentState(report).steps[0].text, /专业人员/);
  }
  const report = scoreAssessment(assessmentMap.trading, {tr41:1}, {care:'substantial'});
  const text = privateReportText(report);
  assert.equal(currentState(report).kind, 'support-now');
  assert.ok(text.includes(report.notices[0].text));
});

test('saved rereading and private export preserve three separate response counts', () => {
  const report = scoreAssessment(assessmentMap.quick, {q1:0, q2:'skip'});
  const row = validateBackup({format:'degendna-private-backup',version:1,values:{[REPORT_KEY]:[report]}})[REPORT_KEY][0];
  assert.equal(privateReportText(row), privateReportText(report));
  assert.match(privateReportText(row), /有效回答 1\/12 · 主动跳过 1 · 尚未作答 10/);
});
