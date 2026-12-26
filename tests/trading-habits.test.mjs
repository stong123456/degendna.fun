import test from 'node:test';
import assert from 'node:assert/strict';
import { HABIT_KEY, practiceWindow, activePlan, lastSeven, localDay, readHabits, updateHabits, validateHabits, weekFor } from '../public/mental-lab/src/habit-store.js';
import { habitSuggestion, practiceActivity } from '../public/mental-lab/src/habit-view.js';
import { assessmentMap, assessments } from '../public/mental-lab/src/assessments.js';
import { practice, isTrading } from '../public/mental-lab/src/trading-practice.js';
import { currentState } from '../public/mental-lab/src/current-state.js';
import { scoreAssessment } from '../public/mental-lab/src/scoring.js';
import { privateSnapshot, validateBackup, replacePrivateData, REPORT_KEY, encryptBackup, decryptBackup } from '../public/mental-lab/src/privacy.js';

function memory() {
  const map = new Map();
  return {
    getItem:k=>map.get(k) ?? null,
    setItem:(k,v)=>map.set(k,v),
    removeItem:k=>map.delete(k)
  };
}
const day = n => new Date(2026,2,n,12);
const plan = {type:'start',id:'p',topic:'fomo',cue:'怕错过',action:'看原计划'};
const entry = {type:'add',id:'x',plan:'p',outcome:'done',day:'2026-03-06'};
function apply(store,command,n = 10) {
  return updateHabits(store.getItem(HABIT_KEY),command,store,day(n));
}
function setup() {
  const store = memory();
  apply(store,plan,1);
  return store;
}

test('all 93 eligible concerns have an editable, specific suggestion without personal evidence',()=>{
  const cues = new Set();
  let count = 0;
  for (const a of assessments.filter(isTrading)) {
    const base = Object.fromEntries(a.items.map(i=>[i.id,0]));
    for (const i of a.items) {
      const s = currentState(scoreAssessment(a,{...base,[i.id]:3}));
      const suggestion = habitSuggestion(s.guidance);
      if (i.kind !== 'burden' || i.notice) {
        assert.equal(suggestion,null,i.id);
        continue;
      }
      count++;
      assert.deepEqual(Object.keys(suggestion).sort(),['action','cue','smaller','topic']);
      assert.ok(practice[suggestion.topic]);
      assert.equal(suggestion.action,s.steps[0].text);
      assert.equal(suggestion.smaller,s.guidance.fallback);
      assert.ok(suggestion.cue.length <= 100 && suggestion.cue.length >= 8);
      assert.ok(suggestion.action.length <= 200 && suggestion.smaller.length <= 200);
      cues.add(suggestion.cue);
      const store = memory();
      const {data} = apply(store,{...plan,...suggestion,id:'entry',report:'private',value:3});
      assert.deepEqual(Object.keys(data.plans[0]).sort(),['action','cue','from','id','to','topic']);
      assert.equal(store.getItem(REPORT_KEY),null);
    }
  }
  assert.equal(count,93);
  assert.equal(cues.size,57);
});

test('partial, skipped, mental, financial and priority support readings never preselect a saved practice',()=>{
  for (const [id,answers,context] of [
    ['fomo',{fm4:4}], ['fomo',{fm4:'skip'}], ['quick',{q1:4}], ['capital',{cp7:1}], ['loss',{ls2:4},{care:'substantial'}]
  ]) {
    assert.equal(habitSuggestion(currentState(scoreAssessment(assessmentMap[id],answers,context)).guidance),null);
  }
});

test('local calendar spans year changes and daylight saving, counts multiple events, separates unknown and skips blank days',()=>{
  const before = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    assert.equal(localDay(new Date('2026-01-02T02:00Z')),'2026-01-01');
    assert.deepEqual(lastSeven(new Date(2026,0,2,0,10)),['2025-12-27','2025-12-28','2025-12-29','2025-12-30','2025-12-31','2026-01-01','2026-01-02']);
    assert.equal(lastSeven(new Date(2026,2,10,0,30))[0],'2026-03-04');
    assert.equal(new Set(lastSeven(new Date(2026,10,2,23,30))).size,7);
    const s = setup();
    for (const [id,d,outcome,reason] of [['a',3,'done'],['b',4,'done'],['c',4,'part','rushed'],
      ['d',9,'missed','rushed'],['e',10,'unknown','hard'],['f',11,'done']]) {
      apply(s,{...entry,id,day:localDay(day(d)),outcome,reason},11);
    }
    const week = weekFor(readHabits(s).data,'p',day(10));
    assert.deepEqual(week.counts,{done:1,part:1,missed:1,unknown:1});
    assert.deepEqual(week.common,['rushed',2]);
    assert.equal(week.events.length,4);
    assert.equal(weekFor(readHabits(s).data,'p',day(28)).events.length,0);
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});

test('a different action starts a distinct round, editing and deletion preserve other rounds',()=>{
  const s = setup();
  apply(s,entry);
  assert.throws(()=>apply(s,{...plan,id:'q',action:'缩短'}));
  assert.throws(()=>apply(s,{...plan,id:'q',replace:'p'}),/相同练习/);
  apply(s,{...plan,id:'q',action:'缩短',replace:'p'},7);
  const {data} = apply(s,{...entry,id:'y',plan:'q',day:'2026-03-07',outcome:'part'});
  assert.equal(activePlan(data).id,'q');
  assert.equal(weekFor(data,'p',day(9)).counts.done,1);
  assert.equal(weekFor(data,'q',day(9)).counts.done,0);
  assert.equal(data.plans[1].action,'看原计划');
  assert.throws(()=>apply(s,{...entry,type:'edit',day:'2026-03-08'}));
  assert.throws(()=>apply(s,{...entry,type:'edit',plan:'q',day:'2026-03-08'}));
  apply(s,{...entry,type:'edit',outcome:'unknown'});
  assert.equal(weekFor(readHabits(s).data,'p',day(9)).counts.unknown,1);
  apply(s,{type:'deleteEvent',plan:'p',id:'x'});
  apply(s,{...entry,id:'z',day:'2026-03-07'});
  apply(s,{type:'finish',plan:'q'});
  assert.equal(activePlan(readHabits(s).data),undefined);
  assert.equal(apply(s,{type:'deletePlan',plan:'p'}).data.events[0].id,'y');
  assert.equal(readHabits(s).data.events.length,1);
  apply(s,{type:'deletePlan',plan:'q'});
  assert.equal(s.getItem(HABIT_KEY),null);
});

test('invalid dates, enums, duplicate clicks and stale tabs cannot overwrite existing data',()=>{
  const s = setup(), old = s.getItem(HABIT_KEY);
  for (const patch of [{day:'2026-02-29'},{day:'2026-02-28'},{day:'2026-03-11'},{day:''},
    {outcome:'__proto__'},{outcome:'no-event'},{reason:'money'},{plan:'wrong'},{id:''}]) {
    assert.throws(()=>apply(s,{...entry,...patch}));
    assert.equal(s.getItem(HABIT_KEY),old);
  }
  const fresh = apply(s,entry);
  assert.throws(()=>apply(s,entry));
  assert.throws(()=>updateHabits(old,{type:'deletePlan',plan:'p'},s,day(10)),/另一页/);
  assert.equal(s.getItem(HABIT_KEY),fresh.raw);
  const blocked = {...s,setItem:()=>{throw Error('quota');}};
  assert.throws(()=>apply(blocked,{...entry,id:'new'}),/存储/);
  assert.equal(s.getItem(HABIT_KEY),fresh.raw);
  s.setItem(HABIT_KEY,'broken');
  assert.throws(()=>readHabits(s));
  assert.throws(()=>apply(s,entry));
  assert.equal(s.getItem(HABIT_KEY),'broken');
});

test('invalid histories and unrecognized fields are rejected as a whole',()=>{
  const s = setup();
  const {data} = apply(s,entry);
  const p=data.plans[0], e=data.events[0];
  for (const changes of [
    {version:0},{plans:[p,p]},{plans:[p,{...p,id:'q'}]},{plans:[{...p,cue:' '}]},
    {plans:[{...p,topic:'quick'}]},{plans:[{...p,action:'a'.repeat(201)}]},
    {plans:[{...p,to:'2026-02-28'}]},{events:[e,e]},{events:[{...e,plan:'missing'}]},
    {events:[{...e,answer:3}]},{events:[{...e,day:'2026-04-31'}]},{report:'private'}
  ]) assert.throws(()=>validateHabits({...data,...changes}));
});

test('encrypted backup v2 round-trips exercises and events independently and can restore v1',async()=>{
  const s = setup();
  apply(s,entry);
  const backup = privateSnapshot(s);
  assert.equal(backup.version,2);
  assert.deepEqual(Object.keys(backup.values),[HABIT_KEY]);
  const password = 'test-habits-local-only';
  const encrypted = await encryptBackup(backup,password);
  const target = memory();
  replacePrivateData(await decryptBackup(encrypted,password),target);
  assert.deepEqual(readHabits(target).data,readHabits(s).data);
  assert.throws(()=>validateBackup({...backup,version:1}));
  const broken = structuredClone(backup);
  broken.values[HABIT_KEY].events[0].reason = 'not-a-reason';
  assert.throws(()=>replacePrivateData(broken,target));
  assert.equal(target.getItem(HABIT_KEY),s.getItem(HABIT_KEY));
  replacePrivateData({...backup,version:1,values:{}},target);
  assert.equal(target.getItem(HABIT_KEY),null);
});

test('a failed final exercise write rolls back the other private categories',()=>{
  const s = setup(), before = s.getItem(HABIT_KEY);
  s.setItem(REPORT_KEY,'[]');
  const incoming = privateSnapshot(s);
  incoming.values[HABIT_KEY].plans[0].action = '不同动作';
  delete incoming.values[REPORT_KEY];
  let fail = true;
  const blocked = {...s,setItem:(k,v)=>{
    if(k === HABIT_KEY && fail){fail = false;throw Error('quota');}
    s.setItem(k,v);
  }};
  assert.throws(()=>replacePrivateData(incoming,blocked));
  assert.equal(s.getItem(REPORT_KEY),'[]');
  assert.equal(s.getItem(HABIT_KEY),before);
});

test('the trading desk reveals only recorded activity, with blanks distinct from execution outcomes', () => {
  const el = (tag, attrs, children) => ({tag,attrs,children});
  const data = {plans:[plan],events:[]};
  const summary = () => practiceActivity(el, practiceWindow(data,7,day(10))).children;
  assert.equal(summary()[1], null);
  data.events = [entry, {...entry,id:'b',outcome:'missed'}, {...entry,id:'c',day:'2026-03-11'}];
  const [label,chart] = summary();
  assert.match(label.children,/记录 2 次，分布在 1 天/);
  assert.equal(chart.children.length,7);
  assert.equal(chart.children[2].attrs['aria-label'],'2026-03-06 记录 2 次');
  assert.equal(chart.children[6].children[0].children,'—');
  assert.doesNotMatch(JSON.stringify(chart),/怕错过|看原计划|missed|done/);
});
