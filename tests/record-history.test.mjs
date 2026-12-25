import test from 'node:test';
import assert from 'node:assert/strict';
import {assessmentMap} from '../public/mental-lab/src/assessments.js';
import {scoreAssessment,buildCompositeProfile,previousComparableRecord,chronologicalRecords,compareRecords} from '../public/mental-lab/src/scoring.js';
import { journalHistory } from '../public/mental-lab/src/storage.js';
import { saveReset } from '../public/mental-lab/src/reset.js';
import { saveMoodRecord } from '../public/mental-lab/src/care-tools.js';

const report=(id,date,value=3)=>({...scoreAssessment(assessmentMap[id],Object.fromEntries(assessmentMap[id].items.map(i=>[i.id,value]))),createdAt:date});
test('restoring records out of order still selects the latest module report without changing stored order',()=>{
 const old=report('fomo','2026-09-01T12:00:00Z',0),latest=report('fomo','2026-10-14T12:00:00Z'),other=report('sleep','2026-10-13T12:00:00Z');
 const input=[old,other,latest],snapshot=JSON.stringify(input);
 assert.equal(buildCompositeProfile(input).modules.find(r=>r.id==='fomo'),latest);
 assert.deepEqual(chronologicalRecords(input),[latest,other,old]);assert.equal(JSON.stringify(input),snapshot);
});
test('comparison uses the nearest earlier compatible report, never the first backup entry or a future report',()=>{
 const current=report('fomo','2026-10-15T12:00:00Z'),old=report('fomo','2026-09-01T12:00:00Z',0),near=report('fomo','2026-10-14T12:00:00Z',2);
 const future=report('fomo','2026-10-16T12:00:00Z'),other=report('sleep','2026-10-14T18:00:00Z'),wrongVersion={...near,version:'future',createdAt:'2026-10-15T10:00:00Z'};
 assert.equal(previousComparableRecord(current,[old,future,other,wrongVersion,near,current]),near);
 assert.equal(previousComparableRecord(current,[future,other,wrongVersion,current]),null);
 assert.equal(previousComparableRecord({...current,createdAt:'invalid'},[old]),null);
});
test('partial same-item comparisons retain only interpretable matching domains and ignore malformed dates',()=>{
 const a=assessmentMap.fomo,current=report('fomo','2026-10-15T12:00:00Z');
 const answers=Object.fromEntries(a.items.map(i=>[i.id,0]));delete answers[a.items[0].id];
 const partial={...scoreAssessment(a,answers),createdAt:'2026-10-14T12:00:00Z'};
 assert.ok(compareRecords(current,partial).length<a.domains.length);
 assert.ok(compareRecords(current,partial).length>0);
 assert.equal(previousComparableRecord(current,[{...current,createdAt:'invalid'},partial]),partial);
 assert.equal(chronologicalRecords([partial,{createdAt:'invalid'}])[0],partial);
});

test('a journal write never replaces damaged data or an inaccessible history', () => {
  const base = {version:1, id:'new', at:'2026-10-21T00:00:00Z'};
  for (const [save, row] of [
    [saveReset, {...base, tool:'pause', values:['text','','','']}],
    [saveMoodRecord, {...base, mood:'平静', note:'text'}]
  ]) {
    const old = {...row, id:'old'};
    for (const raw of ['', 'broken', 'null', '{}', JSON.stringify([old,null]), JSON.stringify([old,old])]) {
      let writes=0;
      assert.throws(()=>save(row, {getItem:()=>raw, setItem:()=>writes++}));
      assert.equal(writes,0);
    }
    assert.throws(()=>save(row, {getItem(){throw Error('denied');}}), /denied/);
  }
});

test('deletion re-reads current journal data and only removes the selected row', () => {
  const journal = journalHistory('test', row => !!row?.id);
  const older = {id:'old',at:'2026-10-20'}, newer = {id:'new',at:'2026-10-21'};
  let raw=JSON.stringify([older]);
  const storage={getItem:()=>raw, setItem:(_,value)=>{raw=value;}};
  assert.deepEqual(journal.read(storage).rows,[older]);
  raw=JSON.stringify([older,newer]);
  assert.deepEqual(journal.read(storage).rows,[newer,older]);
  journal.remove('old',storage);
  assert.deepEqual(JSON.parse(raw),[newer]);
  raw='broken';
  assert.throws(()=>journal.remove('new',storage));
  assert.equal(raw,'broken');
});
