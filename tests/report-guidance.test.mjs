import test from 'node:test';
import assert from 'node:assert/strict';
import { assessments, assessmentMap } from '../public/mental-lab/src/assessments.js';
import { scoreAssessment, financialOrder } from '../public/mental-lab/src/scoring.js';
import { currentState } from '../public/mental-lab/src/current-state.js';
import { tradingRule } from '../public/mental-lab/src/trading-guidance.js';
import { mentalPrompt } from '../public/mental-lab/src/mental-guidance.js';
import { isTrading, practice } from '../public/mental-lab/src/trading-practice.js';
import { resetTools } from '../public/mental-lab/src/reset.js';
import { actionCardText, guidanceText } from '../public/mental-lab/src/report-guidance.js';
import { privateReportText } from '../public/mental-lab/src/report-text.js';
import { validateBackup, REPORT_KEY } from '../public/mental-lab/src/privacy.js';

const trade = assessments.filter(isTrading);
const full = (a, overrides = {}) => ({ ...Object.fromEntries(a.items.map(i => [i.id,0])), ...overrides });
const report = (id, changes, context) => scoreAssessment(assessmentMap[id],full(assessmentMap[id],changes),context);
const state = (id, changes, context) => currentState(report(id,changes,context));

test('all regular trading concerns lead to evidence, explanation, action, example, review and a smaller step', () => {
  const plans = new Set(), ids = new Set();
  for (const a of trade) for (const item of a.items) {
    const rule = tradingRule(item.id);
    if (item.kind !== 'burden' || item.notice) {
      assert.equal(rule,undefined,item.id);
      continue;
    }
    assert.ok(rule,item.id);
    assert.ok(practice[rule.topic] && resetTools.some(t => t.id === rule.tool),item.id);
    assert.ok([rule.why,rule.action,rule.example,rule.check,rule.fallback].every(t => t?.length >= 10),item.id);
    ids.add(item.id);
    plans.add(rule);
    for (const value of [1,4]) {
      const status = state(a.id,{[item.id]:value});
      assert.equal(status.guidance.mode,'trading');
      assert.equal(status.guidance.id,item.id);
      assert.equal(status.guidance.rare,value === 1);
      assert.ok(status.guidance.answer.includes(item.text.replace(/。$/,'')));
      assert.ok(status.guidance.answer.includes(status.evidence[0].response));
      assert.equal(status.guidance.why,rule.why);
      assert.equal(status.title,rule.title);
      assert.deepEqual(status.steps.map(s => s.text),[rule.action,rule.example,rule.check]);
      assert.equal(status.guidance.fallback,rule.fallback);
      assert.equal(status.guidance.limited,false);
    }
    const partial = currentState(scoreAssessment(a,{[item.id]:3}));
    assert.equal(partial.guidance.id,item.id);
    assert.ok(partial.guidance.limited && !partial.guidance.pair && !partial.guidance.secondary);
  }
  assert.equal(ids.size,93);
  assert.equal(plans.size,57);
  assert.equal(new Set([...plans].map(p => p.fallback)).size,plans.size);
});

test('a changed answer in the same group changes the recommendation and removes obsolete evidence', () => {
  const initial = state('loss',{ls1:4,ls2:3,ls8:3});
  assert.match(initial.title,/资金上限/);
  assert.match(initial.guidance.pair.text,/无计划再入场/);
  assert.ok(initial.guidance.secondary.answer.includes('准备休息'));
  const changed = state('loss',{ls1:4,ls2:0,ls8:3});
  assert.match(changed.title,/无计划的下一笔/);
  assert.equal(changed.guidance.pair,null);
  assert.doesNotMatch(guidanceText(changed).join(''),/增加了原先计划的交易资金/);
  assert.notEqual(changed.steps[0].text,initial.steps[0].text);
  assert.equal(state('loss',{ls1:4,ls2:1}).guidance.id,'ls2');
  assert.equal(state('fomo',{fm4:3,fm5:3}).guidance.id,'fm5');
  assert.equal(state('fomo',{fm4:4,fm5:3}).guidance.id,'fm4');
  assert.notEqual(state('trading',{tr15:3}).title,state('trading',{tr23:3}).title);
});

test('all 16 paired readings require two endorsed answers with sufficient coverage', () => {
  const combinations = ['fm4 fm5','fm1 fm5','ls1 ls2','ls7 ls8','mb2 mb4','ex4 ex7','sg1 sg3','sg4 sg5',
    'cp4 cp5','cp1 cp2','hd3 hd4','hd8 hd9','wn2 wn6','tr3 tr25','tr4 tr17','tr1 tr33'];
  const texts = new Set();
  for (const combo of combinations) {
    const [x,y] = combo.split(' ');
    const a = trade.find(a => a.items.some(i => i.id === x));
    const answers = {[x]:2,[y]:3};
    const g = state(a.id,answers).guidance;
    assert.ok(g.pair,combo);
    texts.add(g.pair.text);
    const other = a.items.find(i => i.id === (g.id === x ? y : x));
    assert.ok(g.pair.answer.includes(other.text.replace(/。$/,'')));
    for (const value of [0,1,'skip']) assert.ok(!state(a.id,{[x]:3,[y]:value}).guidance.pair);
    assert.ok(!currentState(scoreAssessment(a,answers)).guidance.pair);
  }
  assert.equal(texts.size,16);
});

test('financial flags stand alone, show all selected concerns and yield to urgent life impact', () => {
  const checked = [];
  for (const a of trade) for (const item of a.items.filter(i => i.notice === 'financial')) {
    const r = scoreAssessment(a,{[item.id]:1});
    const s = currentState(r);
    checked.push(item.id);
    assert.equal(s.kind,'specific-concern');
    assert.deepEqual(s.evidence.map(e => e.id),[item.id]);
    assert.equal(s.steps[0].when,'现在');
    assert.equal(s.priorityTool,'support');
    assert.equal(actionCardText(s),null);
    assert.ok(!s.guidance);
  }
  assert.deepEqual(checked.sort(),[...financialOrder].sort());
  const all = report('capital',{cp7:1,cp8:1,cp9:1,cp4:4});
  for (const term of ['食宿费用','逾期还款','共同资金']) {
    assert.ok(currentState(all).description.includes(term));
    assert.ok(privateReportText(all).includes(term));
  }
  assert.doesNotMatch(state('capital',{cp7:1}).description,/逾期还款|共同资金/);
  const urgent = report('capital',{cp7:1,cp4:4},{care:'substantial'});
  assert.equal(currentState(urgent).kind,'support-now');
  assert.match(privateReportText(urgent),/食宿费用/);
  for (const context of [{work:'clear'},{change:'worse'},{intensity:'distressing'},{duration:'months'}]) {
    const s = state('fomo',{fm4:4,fm5:4},context);
    assert.equal(s.priorityTool,'support');
    assert.ok(!s.guidance);
    assert.equal(actionCardText(s),null);
  }
  assert.ok(state('loss',{ls1:4},{work:'some'}).guidance.context.includes('影响生活'));
});

test('supporting habits require corroboration and never erase an actionable concern', () => {
  const a = assessmentMap.fomo;
  for (const answers of [{}, {fm4:'skip'}, {fm10:4,fm11:4,fm12:4}]) {
    assert.equal(currentState(scoreAssessment(a,answers)).guidance,undefined);
  }
  const one = state('fomo',{fm10:4});
  assert.equal(one.guidance.mode,'general');
  assert.equal(actionCardText(one),null);
  const habits = {fm10:3,fm11:4};
  assert.equal(state('fomo',habits).guidance.mode,'maintain');
  const both = state('fomo',{...habits,fm4:3});
  assert.equal(both.guidance.id,'fm4');
  assert.ok(both.guidance.keep.answer.includes(a.items.find(i => i.id === 'fm11').text.replace(/。$/,'')));
  assert.equal(state('fomo',{...habits,fm12:'skip',fm4:3}).guidance.keep,null);
});

test('mental suggestions use the selected group across all 13 modules and 35 concern groups', () => {
  const modules = assessments.filter(a => !a.safetyOnly && !isTrading(a));
  const examples = new Set();
  for (const a of modules) for (const d of a.domains.filter(d => d.kind === 'burden')) {
    const prompt = mentalPrompt(a.id,d.key);
    const answers = Object.fromEntries(d.items.filter(i => !i.notice).map(i => [i.id,3]));
    const s = state(a.id,answers);
    assert.equal(s.guidance.mode,'mental',a.id);
    assert.equal(s.guidance.key,d.key);
    assert.equal(s.title,prompt.title);
    assert.equal(s.steps[1].text,prompt.example);
    assert.equal(s.steps[2].text,prompt.check);
    assert.ok(answers[s.guidance.id]);
    examples.add(prompt.example);
  }
  assert.equal(modules.length,13);
  assert.equal(examples.size,35);
  assert.ok(!state('sleep',{sl7:1,sl2:4}).guidance);
  assert.ok(!state('stress',{s17:1}).guidance);
});

test('portable card contains only editorial prompts while the private report and restored reading retain evidence', () => {
  const r = report('loss',{ls1:4,ls2:3,ls8:3,ls10:3,ls11:4});
  const original = JSON.stringify(r);
  const s = currentState(r);
  const card = actionCardText(s);
  const privateText = privateReportText(r);
  for (const t of [s.title,...s.steps.map(x => x.text),s.guidance.fallback]) {
    assert.ok(card.includes(t) && privateText.includes(t),t);
  }
  for (const t of [s.guidance.answer,s.guidance.pair.answer,s.guidance.secondary.answer,s.guidance.keep.answer,r.createdAt]) {
    assert.ok(privateText.includes(t) && !card.includes(t),t);
  }
  assert.equal(card,actionCardText(state('loss',{ls2:1})));
  assert.doesNotMatch(card,/几乎总是|做了一部分|经常|undefined/);
  const restored = validateBackup({format:'degendna-private-backup',version:1,values:{[REPORT_KEY]:[r]}})[REPORT_KEY][0];
  assert.deepEqual(currentState(restored).guidance,s.guidance);
  assert.equal(JSON.stringify(r),original);
});
