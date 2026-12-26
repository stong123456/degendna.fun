import test from 'node:test';
import assert from 'node:assert/strict';
import { modelMessages, reviewPair } from '../apps/xiaojing-ai/src/conversation.js';
import { historyList } from '../apps/xiaojing-ai/src/history.js';
import { calculateWorkflowResult, deriveStatusCard } from '../apps/xiaojing-ai/src/workflows.js';
import { deriveTriggerMap, deriveDisciplineStats, urgeChange } from '../apps/xiaojing-ai/src/discipline.js';

const scope=Symbol();
const messages = Array.from({length:14},(_,i)=>({
  role:i%2?'assistant':'user', id:'m'+i, content:'content'+i, scope, timestamp:i
}));

test('model history uses at most five complete pairs in this provider session, no identifiers',()=>{
  const payload=modelMessages(messages,scope,'new');
  assert.equal(payload.length,11);
  assert.deepEqual(payload[0],{role:'user',content:'content4'});
  assert.deepEqual(payload.at(-1),{role:'user',content:'new'});
  assert.ok(payload.every(item=>Object.keys(item).length===2));
  assert.equal(modelMessages(messages,Symbol(),'new').length,1);
});

test('safety support, restored records, offline replies and failed responses end model context',()=>{
  for (const overrides of [{sensitive:true},{scope:undefined},{scope:null},{scope:Symbol()},{role:'user'}]) {
    const history = messages.map((m,i)=>i===11?{...m,...overrides}:m);
    assert.deepEqual(modelMessages(history,scope,'new').map(m=>m.content),['content12','content13','new']);
  }
  assert.equal(modelMessages([{...messages[0],sensitive:true},messages[1]],scope,'x').length,1);
  assert.equal(modelMessages(messages.slice(0,-1),scope,'x').length,1);
});

test('saving an earlier answer uses that exact turn and rejects unpaired or sensitive entries',()=>{
  assert.deepEqual(reviewPair(messages,'m1'),{user:'content0',assistant:'content1'});
  assert.equal(reviewPair(messages,'m2'),null);
  assert.equal(reviewPair(messages,'unknown'),null);
  assert.equal(reviewPair([{...messages[0],sensitive:true},messages[1]],'m1'),null);
});

test('malformed history, stale tabs and full storage do not replace the previous list',()=>{
  let raw='broken';
  const storage={getItem:()=>raw,setItem:(_,v)=>{raw=v;}};
  const history=historyList('test',1,r=>typeof r.content==='string');
  for (const value of ['broken','[null]','{}','[{"id":"x"}]']) {
    raw=value;
    assert.throws(()=>history.replace([],[],storage));
    assert.equal(raw,value);
  }
  raw='[]';
  const row={id:'a',content:'private'};
  assert.deepEqual(history.replace([],[row,row],storage),[row]);
  assert.throws(()=>history.replace([],[],storage));
  storage.setItem=()=>{throw Error('Quota');};
  assert.throws(()=>history.replace([row],[],storage),/Quota/);
  assert.deepEqual(JSON.parse(raw),[row]);
});

test('a high plan execution score is not high decision load or a proxy for impulse intensity',()=>{
  const r=calculateWorkflowResult('review',{stop:5,plan:5,asset:'private'});
  assert.equal(r.score,100);
  assert.equal(deriveStatusCard([r]).emotion,'执行回顾');
  assert.equal(deriveStatusCard([r]).trigger,r.title);
  const map=deriveTriggerMap([r],[]);
  assert.equal(map.total,0);
  assert.doesNotMatch(map.confidence,/稳定/);
});

test('recorded urge increases count in both summaries, even from zero, and future events are excluded',()=>{
  const now=Date.now();
  const make=(a,b,time=now)=>({urgeBefore:a,urgeAfter:b,status:'completed',trigger:'其他',completedAt:time});
  const checks=[make(0,6),make(5,3)];
  const stats=deriveDisciplineStats(checks,[]);
  const period=deriveTriggerMap([...checks,make(8,1,now+1)],[],7,now);
  assert.equal(stats.averageReduction,-2);
  assert.equal(period.averageReduction,-2);
  assert.equal(period.total,2);
  assert.equal(urgeChange(period.averageReduction),'↑ 2');
  assert.equal(urgeChange(4),'↓ 4');
  assert.equal(urgeChange(null),'—');
  assert.match(period.insight,/上升 2 档/);
});

test('weekly trend bins follow local dates and include the last hour of the long DST day',()=>{
  const prev = process.env.TZ;
  try {
    process.env.TZ='America/New_York';
    const now=new Date(2026,10,1,23,59).getTime();
    const row={status:'completed',completedAt:now-1,urgeBefore:1,urgeAfter:1,trigger:'其他'};
    const map=deriveTriggerMap([row],[],7,now);
    assert.equal(map.trend.at(-1).count,1);
    assert.equal(map.trend.reduce((sum,b)=>sum+b.count,0),map.total);
  } finally {
    if (prev===undefined) delete process.env.TZ; else process.env.TZ=prev;
  }
});
