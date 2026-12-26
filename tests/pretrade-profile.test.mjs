import test from 'node:test';
import assert from 'node:assert/strict';
import { checks, reflect } from '../public/mental-lab/src/pretrade.js';
import { practice } from '../public/mental-lab/src/trading-practice.js';
import { practiceWindow, calendarDays, localDay } from '../public/mental-lab/src/habit-store.js';
import { coaching, coachDraft } from '../public/mental-lab/src/practice-profile.js';
import { resetTools, weekReview } from '../public/mental-lab/src/reset.js';
import { assessmentMap } from '../public/mental-lab/src/assessments.js';
import { validateBackup, readDraft, REPORT_KEY } from '../public/mental-lab/src/privacy.js';
import { scoreAssessment, isCurrentRecord } from '../public/mental-lab/src/scoring.js';

test('all 500 combinations including skips have attributable evidence and working destinations',()=>{
  let combinations = [{}];
  for (const [key,,options] of checks)
    combinations = combinations.flatMap(a=>[a,...options.map(([id])=>({...a,[key]:id}))]);
  assert.equal(combinations.length,500);
  for (const a of combinations) {
    const {answered,missing,concerns} = reflect(a);
    assert.equal(answered,Object.keys(a).length);
    assert.equal(missing,4-answered);
    const expected = Object.values(a).filter(id=>!['free','plan','both','steady'].includes(id));
    assert.deepEqual(concerns.map(c=>c.id).sort(),expected.sort());
    for (const c of concerns) {
      assert.ok(c.title && c.action && c.verify && c.evidence);
      assert.ok(resetTools.some(t=>t.id===c.tool));
      if (c.topic) assert.ok(practice[c.topic]);
    }
    if (['essential','borrowed','unsure'].includes(a.funds)) {
      assert.equal(concerns[0].id,a.funds);
      assert.equal(concerns[0].topic,undefined);
    }
  }
  assert.equal(reflect({funds:'typo',state:'free'}).answered,0);
});

const now = new Date(2026,0,10,11);
const data = {
  plans:[{id:'n',topic:'loss',cue:'PRIVATE-CUE',action:'PRIVATE-ACTION'},{id:'o',topic:'loss'},{id:'z',topic:'fomo'}],
  events:[
    ['n','2026-01-10','missed','rushed'], ['n','2026-01-10','part','hard'],
    ['n','2026-01-09','unknown','rushed'], ['n','2026-01-08','done','rushed'],
    ['o','2025-12-12','missed','hard'], ['o','2025-12-11','done',''],
    ['z','2026-01-01','part','unclear'], ['n','2026-01-11','part','rushed']
  ].map(([plan,day,outcome,reason],i)=>({plan,day,outcome,reason,id:'PRIVATE-'+i}))
};
test('30 local dates include both endpoints, omit future and prior rows and keep same-topic rounds apart',()=>{
  const period = practiceWindow(data,30,now,'loss');
  assert.equal(period.daily.size,30);
  assert.equal(period.daily.get('2026-01-10'),2);
  assert.equal(period.daily.get('2025-12-12'),1);
  assert.equal(period.total,5);
  assert.equal(period.activeDays,4);
  assert.equal(period.rounds.size,2);
  assert.deepEqual(period.rounds.get('n').counts,{done:1,part:1,missed:1,unknown:1});
  assert.equal(period.rounds.get('o').counts.missed,1);
  assert.equal(period.rounds.get('o').all.length,2);
  assert.equal(practiceWindow(data,30,now,'capital').total,0);
});
test('ties, unknown outcomes and missing obstacles do not generate a false main cause',()=>{
  const {rounds} = practiceWindow(data,30,now);
  const current = rounds.get('n');
  assert.deepEqual(current.leading,['rushed','hard']);
  assert.match(coaching(current).join(''),/各出现 1 次/);
  assert.match(coaching(rounds.get('o')).join(''),/缩到一步/);
  assert.match(coaching({counts:{unknown:2}})[0],/暂时没有/);
  assert.match(coaching({counts:{done:1}})[0],/提醒/);
  assert.match(coaching({counts:{part:1,missed:0},leading:[]})[0],/停在哪/);
});
test('manual prompt is a fixed template with only public labels and aggregate counts',()=>{
  const prompt = coachDraft(practiceWindow(data,30,now).rounds.get('n'));
  assert.doesNotMatch(prompt,/PRIVATE|2026|2025|undefined/);
  assert.match(prompt,/当时太急1次/);
  assert.match(prompt,/记不清1次/);
  assert.match(prompt,/不需要下单/);
});
test('Reset and practice use the same local calendar week across daylight saving changes',()=>{
  const tz=process.env.TZ;
  try {
    process.env.TZ='America/New_York';
    for (const n of [new Date(2026,2,10,0,5),new Date(2026,10,4,23,50)]) {
      const dates=calendarDays(30,n);
      assert.equal(new Set(dates).size,30);
      assert.equal(dates.at(-1),localDay(n));
      const rows = [6,7,-1].map((offset,i)=>({id:'e'+i,tool:'pause',version:1,values:['x','','',''],
        at:new Date(n.getFullYear(),n.getMonth(),n.getDate()-offset,0,0).toISOString()}));
      assert.equal(weekReview(rows,n).count,1);
    }
  } finally {
    if (tz===undefined) delete process.env.TZ; else process.env.TZ=tz;
  }
});
test('damaged or missing evidence, conflicting context and impossible skip counts stop restoration',()=>{
  const report = scoreAssessment(assessmentMap.quick,{q1:4,q2:'skip'},{work:'clear'});
  const restore = r => validateBackup({format:'degendna-private-backup',version:2,values:{[REPORT_KEY]:[r]}});
  assert.equal(restore(report)[REPORT_KEY][0].skipped,1);
  for (const change of [
    r=>r.domains[0].evidence.pop(),r=>r.context.pop(),r=>r.context.push(r.context[0]),
    r=>r.skipped=r.totalItems,r=>r.safetyTriggered=true
  ]) {
    const row=structuredClone(report);
    change(row);
    assert.equal(isCurrentRecord(row),false);
    assert.throws(()=>restore(row));
  }
});
test('restored drafts cannot silently discard invalid answers or accept safety content',()=>{
  const draft = {id:'quick',version:assessmentMap.quick.version,answers:{q1:0},context:{},at:now.toISOString()};
  const read = patch=>readDraft({getItem:()=>JSON.stringify({...draft,...patch})});
  assert.deepEqual(read({extra:1}),draft);
  for (const invalid of [{answers:[]},{answers:{q1:8}},{context:{safety:'yes'}},{context:{work:'invalid'}}])
    assert.equal(read(invalid),null);
});
