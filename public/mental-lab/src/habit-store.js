import { localStore } from './storage.js';
import { tradingTopics } from './trading-topics.js';

// A plan and its entries share one atomic localStorage write. Never store a report,
// an item ID, an answer, a market identifier or a trading result here.
export const HABIT_KEY = 'degendna-trading-habits-v1';
export const outcomes = { done:'做到了', part:'做了一部分', missed:'没做到', unknown:'记不清' };
export const reasons = {
  rushed:'当时太急', forgot:'事后才想起', hard:'步骤太多', unclear:'条件不清楚', interrupted:'被打断了'
};
const limits = {plans:100, events:1000};
const topics = new Set(tradingTopics.map(t => t.id));
const pad = n => String(n).padStart(2,'0');

export function localDay(date = new Date()) {
  return [date.getFullYear(), pad(date.getMonth()+1), pad(date.getDate())].join('-');
}

// Calendar days, including the local day of capture. Never subtract 24-hour durations.
export function calendarDays(length, now = new Date()) {
  return Array.from({length}, (_,i) => localDay(new Date(now.getFullYear(),now.getMonth(),now.getDate()-length+1+i,12)));
}
export const lastSeven = now => calendarDays(7,now);

function validDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return false;
  const date = new Date(day + 'T12:00:00Z');
  return Number.isFinite(+date) && date.toISOString().startsWith(day);
}
const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
const fields = (r,keys) => r && typeof r === 'object' && !Array.isArray(r) &&
  Object.keys(r).length === keys.length && keys.every(k => Object.hasOwn(r,k));
const text = (t,max) => typeof t === 'string' && t.trim() && t.length <= max;
const invalid = () => { throw Error('练习记录不完整或版本不支持，已停止写入。请保留原数据并检查备份。'); };

export function validateHabits(data) {
  if (!fields(data,['version','plans','events']) || data.version !== 1 ||
      !Array.isArray(data.plans) || data.plans.length > limits.plans ||
      !Array.isArray(data.events) || data.events.length > limits.events) invalid();
  const plans = new Map(), events = new Set();
  // Most recent first. Starting a different round always closes the previous one.
  let nextStart;
  for (const p of data.plans) {
    if (!fields(p,['id','topic','cue','action','from','to']) ||
        !validId(p.id) || plans.has(p.id) || !topics.has(p.topic) ||
        !text(p.cue,100) || !text(p.action,200) || !validDay(p.from) ||
        (p.to === null ? !!nextStart : (!validDay(p.to) || p.to < p.from || p.to > nextStart))) invalid();
    plans.set(p.id,p);
    nextStart = p.from;
  }
  for (const e of data.events) {
    const p = plans.get(e?.plan);
    if (!p || !fields(e,['id','plan','day','outcome','reason']) ||
        !validId(e.id) || events.has(e.id) || !validDay(e.day) ||
        e.day < p.from || (p.to && e.day > p.to) ||
        typeof e.outcome !== 'string' || !Object.hasOwn(outcomes,e.outcome) ||
        (e.reason !== '' && (typeof e.reason !== 'string' || !Object.hasOwn(reasons,e.reason)))) invalid();
    events.add(e.id);
  }
  return data;
}

export const activePlan = data => data.plans.find(p => !p.to);
export function readHabits(storage = localStore) {
  const raw = storage.getItem(HABIT_KEY);
  if (raw === null) return {raw, data:{version:1,plans:[],events:[]}};
  let parsed;
  try { parsed = JSON.parse(raw); } catch { invalid(); }
  return {raw, data:validateHabits(parsed)};
}

// Build day and plan indexes together. All outcome counts stay within one round.
export function practiceWindow(data, length, now = new Date(), topic = '') {
  const days = calendarDays(length,now);
  const daily = new Map(days.map(day=>[day,0]));
  const rounds = new Map();
  for (const plan of data.plans) {
    if (topic && plan.topic !== topic) continue;
    const counts = Object.fromEntries(Object.keys(outcomes).map(k=>[k,0]));
    rounds.set(plan.id,{plan,days,counts,events:[],all:[],obstacles:{},daily:new Map()});
  }
  let total = 0;
  for (const e of data.events) {
    const round = rounds.get(e.plan);
    if (!round) continue;
    round.all.push(e);
    if (!daily.has(e.day)) continue;
    total++;
    daily.set(e.day,daily.get(e.day)+1);
    round.events.push(e);
    round.daily.set(e.day,(round.daily.get(e.day)||0)+1);
    round.counts[e.outcome]++;
    if (e.reason && (e.outcome==='part' || e.outcome==='missed')) {
      round.obstacles[e.reason] = (round.obstacles[e.reason]||0)+1;
    }
  }
  for (const r of rounds.values()) {
    const ordered = Object.entries(r.obstacles).sort((a,b)=>b[1]-a[1]);
    r.common = ordered[0];
    r.leading = ordered.filter(([,n])=>n===r.common[1]).map(([code])=>code);
  }
  return {days,daily,total,activeDays:[...daily.values()].filter(Boolean).length,rounds};
}

export function weekFor(data, planId, now = new Date()) {
  return practiceWindow(data,7,now).rounds.get(planId);
}

const conflict = '另一页已更改练习。当前输入仍保留，请核对后重新打开练习。';
const missing = () => { throw Error(conflict); };

function apply(data,cmd,today) {
  const active = activePlan(data);
  const p = data.plans.find(p => p.id === cmd.plan);
  switch (cmd.type) {
    case 'start': {
      if (data.plans.length >= limits.plans) throw Error('已满 100 轮，请先备份并删除不需要的旧练习。');
      const plan = {id:cmd.id,topic:cmd.topic,cue:cmd.cue.trim(),action:cmd.action.trim(),from:today,to:null};
      if (!text(plan.cue,100) || !text(plan.action,200)) throw Error('请写下一个具体情境和一个动作。');
      if (active) {
        if (active.id !== cmd.replace) missing();
        if (['cue','action','topic'].every(k => active[k] === plan[k])) throw Error('相同练习已经在进行中，可以直接继续。');
        active.to = today;
      }
      data.plans.unshift(plan);
      break;
    }
    case 'finish':
      if (!p || active !== p) missing();
      p.to = today;
      break;
    case 'deletePlan':
      if (!p) missing();
      data.plans = data.plans.filter(row => row !== p);
      data.events = data.events.filter(e => e.plan !== p.id);
      break;
    case 'add':
    case 'edit':
    case 'deleteEvent': {
      if (!p || !validId(cmd.id)) missing();
      const i = data.events.findIndex(e => e.id === cmd.id);
      if (cmd.type !== 'add' && data.events[i]?.plan !== p.id) missing();
      if (cmd.type === 'deleteEvent') { data.events.splice(i,1); break; }
      if (!validDay(cmd.day) || cmd.day > today || cmd.day < p.from || (p.to && cmd.day > p.to))
        throw Error('请选择这轮练习期间的日期，最晚为今天。');
      const row = {id:cmd.id,plan:p.id,day:cmd.day,outcome:cmd.outcome,reason:cmd.reason ?? ''};
      if (cmd.type === 'edit') data.events[i] = row;
      else {
        if (i !== -1) throw Error('这次已经记过了。');
        if (data.events.length >= limits.events) throw Error('已满 1000 条，请备份后删除不需要的记录。');
        data.events.unshift(row);
      }
      break;
    }
    default: invalid();
  }
  return validateHabits(data);
}

// Serialize cooperating tabs, including backup/restore, where Web Locks are available.
// Also re-check the exact snapshot seen by the user, including on older browsers.
export function withHabitLock(task) {
  const locks = globalThis.window?.navigator?.locks;
  return locks ? locks.request(HABIT_KEY,task) : task();
}

export function updateHabits(expected,cmd,storage = localStore,now = new Date()) {
  return withHabitLock(() => {
    const {raw,data} = readHabits(storage);
    if (raw !== expected) missing();
    const next = apply(data,cmd,localDay(now));
    const encoded = next.plans.length ? JSON.stringify(next) : null;
    if (storage.getItem(HABIT_KEY) !== expected) missing();
    try {
      if (encoded === null) storage.removeItem(HABIT_KEY);
      else storage.setItem(HABIT_KEY,encoded);
    } catch { throw Error('未能保存。请检查浏览器存储权限或剩余空间，输入仍在本页。'); }
    if (storage.getItem(HABIT_KEY) !== encoded) missing();
    return {data:next,raw:encoded};
  });
}
