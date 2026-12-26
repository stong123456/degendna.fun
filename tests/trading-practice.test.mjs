import test from 'node:test';
import assert from 'node:assert/strict';
import { assessmentMap, assessments } from '../public/mental-lab/src/assessments.js';
import { practice, stages, isTrading } from '../public/mental-lab/src/trading-practice.js';
import { tradingTopics } from '../public/mental-lab/src/trading-topics.js';
import { currentState } from '../public/mental-lab/src/current-state.js';
import { resetTools } from '../public/mental-lab/src/reset.js';
import { scoreAssessment, compareRecords } from '../public/mental-lab/src/scoring.js';
import { privateReportText } from '../public/mental-lab/src/report-text.js';
import { validateBackup, REPORT_KEY } from '../public/mental-lab/src/privacy.js';
import { typeOptions } from '../public/mental-lab/src/recent-type.js';

test('all eight practice choices map once to their self-check and a working tool', () => {
  const live = assessments.filter(a => !a.safetyOnly);
  const count = list => [list.length, list.flatMap(a => a.items).length];
  assert.deepEqual(count(live.filter(isTrading)), [9, 146]);
  assert.deepEqual(count(live.filter(a => !isTrading(a))), [13, 255]);
  const ids = stages.flatMap(([, group]) => group);
  assert.equal(new Set(ids).size, 8);
  assert.deepEqual(ids.toSorted(), tradingTopics.map(t => t.id).sort());
  assert.deepEqual(Object.keys(practice).sort(), ids.toSorted());
  for (const id of ids) {
    const a = assessmentMap[id], p = practice[id];
    assert.ok(resetTools.some(t => t.id === a.tool));
    assert.ok(p.label && p.cue && p.smaller && p.action && p.smaller !== p.action);
    assert.equal(a.domains.filter(d => d.kind === 'resource').length, 1);
  }
});

test('the first four topics keep their versions and existing report codes', () => {
  for (const [index, id] of ['fomo','loss','marketbound','execution'].entries()) {
    assert.equal(assessmentMap[id].version, 'topics-20261016-v1');
    assert.deepEqual(typeOptions(id).map(t => t.code), [1,2,3,4].map(n => 'TP' + (index + 1) + n));
  }
});

test('capital events take precedence separately, even with incomplete coverage', () => {
  const cases = {cp7:'食宿费用', cp8:'逾期还款', cp9:'共同资金'};
  for (const [item, phrase] of Object.entries(cases)) {
    const r = scoreAssessment(assessmentMap.capital, {[item]:1, cp10:4, cp11:4, cp12:4});
    assert.equal(currentState(r).kind, 'specific-concern');
    assert.deepEqual(r.notices[0].evidence.map(e => e.id), [item]);
    assert.ok(r.notices[0].text.includes(phrase));
    assert.ok(privateReportText(r).includes(r.notices[0].text));
    for (const other of Object.values(cases)) {
      if (other !== phrase) assert.ok(!r.notices[0].text.includes(other));
    }
    const urgent = scoreAssessment(assessmentMap.capital, {[item]:1}, {care:'substantial'});
    assert.equal(currentState(urgent).kind, 'support-now');
    assert.ok(privateReportText(urgent).includes(urgent.notices[0].text));
  }
  const none = scoreAssessment(assessmentMap.capital, {cp7:0, cp8:'skip', cp9:99});
  assert.deepEqual(none.notices, []);
  assert.equal(none.answered, 1);
});

test('leverage can be skipped and multiple concrete financial impacts retain their evidence', () => {
  const input = {cp4:'skip', cp5:'skip', cp6:'skip', cp7:1, cp8:1, cp9:1};
  const r = scoreAssessment(assessmentMap.capital, input);
  const group = r.domains.find(d => d.key === 'leverage');
  assert.equal(group.interpretable, false);
  assert.equal(group.answered, 0);
  assert.equal(r.skipped, 3);
  assert.deepEqual(r.notices[0].evidence.map(e => e.id), ['cp7','cp8','cp9']);
  assert.match(r.notices[0].text, /食宿费用/);
});

test('new topic records survive a backup round trip without sharing a comparison across topics', () => {
  const rows = ['signals','capital','holding','winning'].map(id => {
    const a = assessmentMap[id];
    assert.equal(a.version, 'practice-2.4-v1');
    return scoreAssessment(a, Object.fromEntries(a.items.map(i => [i.id,3])));
  });
  const restored = validateBackup({format:'degendna-private-backup', version:1, values:{[REPORT_KEY]:rows}})[REPORT_KEY];
  for (const row of rows) {
    const matching = restored.find(r => r.id === row.id);
    assert.equal(privateReportText(matching), privateReportText(row));
    assert.equal(compareRecords(row, matching).length,4);
    assert.deepEqual(compareRecords(row, restored.find(r => r.id !== row.id)), []);
  }
});
