import { activePlan, localDay, outcomes, reasons, readHabits, updateHabits, practiceWindow } from './habit-store.js';
import { monthPanel } from './practice-profile.js';
import { practice } from './trading-practice.js';
import { tradingRule } from './trading-guidance.js';
import { resetTools } from './reset.js';
import { assessmentMap } from './assessments.js';

const uid = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-');
const formatDay = day => day.slice(5).replace('-', '/');
const plain = (el,label,onclick,cls = 'habit-link') => el('button',{type:'button',class:cls,onclick},label);
const choices = (el,map,selected) => Object.entries(map).map(([key,label]) =>
  el('option',{value:key,selected:selected === key},label));
const labels = Object.fromEntries(Object.entries(practice).map(([id,p]) => [id,p.label]));
const errorText = error => error instanceof DOMException
  ? '无法使用本机存储。请检查浏览器权限，暂时只在本页尝试。' : error.message;

function modal(el,title) {
  const dialog = el('dialog',{class:'habit-dialog', 'aria-label':title, onclose:()=>dialog.remove()});
  document.querySelector('.product-shell').append(dialog);
  return dialog;
}

// Match stored wording to public prompts. No link to the originating answer is saved.
function original(plan) {
  const common = practice[plan.topic];
  if (plan.action === common.action) return {...plan,smaller:common.smaller};
  const modules = Object.keys(practice).map(id=>assessmentMap[id]).concat(assessmentMap.trading);
  for (const a of modules) for (const item of a.items) {
    const rule = tradingRule(item.id);
    if (rule?.topic !== plan.topic) continue;
    if (rule.action === plan.action) return {...plan,smaller:rule.fallback,check:rule.check,tool:rule.tool};
    if (rule.fallback === plan.action) return {...plan,tool:rule.tool};
  }
  return plan;
}

export function habitSuggestion(g) {
  const rule = g?.mode === 'trading' && !g.limited && tradingRule(g.id);
  return rule ? {topic:rule.topic,cue:rule.cue,action:rule.action,smaller:rule.fallback} : null;
}

export function openHabitEditor(el, seed, onSaved, {small = false, report = false, expected} = {}) {
  const dialog = modal(el,'设定交易练习');
  let snapshot;
  const notice = el('p',{role:'alert'});
  try { snapshot = readHabits(); } catch (error) { notice.textContent = errorText(error); }
  if (snapshot && expected !== undefined && snapshot.raw !== expected) {
    notice.textContent = '练习已有变化，请关闭后重新打开本页再调整。';
    snapshot = null;
  }
  const current = snapshot && activePlan(snapshot.data);
  const initial = seed || {topic:'fomo',...practice.fomo};
  const topic = el('select',{},choices(el,labels,initial.topic));
  const cue = el('textarea',{rows:2,maxlength:100,required:true});
  const action = el('textarea',{rows:3,maxlength:200,required:true});
  const toggle = plain(el,'',() => {
    preview.hidden = true;
    const swap = action.value;
    action.value = alternate;
    alternate = swap;
    toggle.textContent = '换回上一个动作';
  });
  let alternate;
  const fill = () => {
    const item = topic.value === initial.topic ? initial : practice[topic.value];
    cue.value = item.cue;
    const useSmall = small && item === initial && item.smaller;
    action.value = useSmall ? item.smaller : item.action;
    alternate = useSmall ? item.action : item.smaller;
    toggle.hidden = !alternate;
    toggle.textContent = useSmall ? '换回原来的动作' : '换个更小的动作';
  };
  fill();
  topic.onchange = fill;
  const preview = el('div',{class:'habit-try',hidden:true,role:'status'});
  const once = plain(el,'只试这一次',() => {
    if (!form.reportValidity()) return;
    preview.hidden = false;
    preview.replaceChildren(el('small',{},'这次先试试 · 不保存'),el('p',{},cue.value),el('strong',{},action.value));
    preview.scrollIntoView({block:'nearest'});
  },'secondary');
  const save = el('button',{class:'habit-main',type:'submit',disabled:!snapshot},current ? '换成这条练习并保存' : '只把这条练习存到本机');
  const cancel = plain(el,'取消',()=>dialog.close());
  const form = el('form',{class:'habit-form',autocomplete:'off',oninput:()=>{preview.hidden = true;},onsubmit:async e=>{
    e.preventDefault();
    if (save.disabled || !snapshot) return;
    if (current && !confirm('确定更换练习？原练习将结束，已存记录保留，之后分开回看。')) return;
    save.disabled = true;
    try {
      await updateHabits(snapshot.raw,{type:'start',id:uid(),topic:topic.value,
        cue:cue.value,action:action.value,replace:current?.id});
    } catch (error) {
      notice.textContent = errorText(error);
      save.disabled = false;
      notice.scrollIntoView({block:'nearest'});
      return;
    }
    dialog.close();
    onSaved();
  }},[
    el('div',{class:'habit-row'},[el('h2',{},'下次，我先做这一件事'),cancel]),
    el('label',{},['选择情境',topic]),
    el('label',{},['当我遇到',cue]),
    el('label',{},['我先做这个动作',action]),
    toggle,
    !initial.smaller && small ? el('small',{},'把动作缩成一个做得到的步骤，再保存为新一轮。') : null,
    preview,
    el('small',{},'可改写。不必填写账户、金额等私人信息。仅在当前浏览器保存情境和动作，未加密。' +
      (report ? '不会保存报告、回答或当页复盘选择。' : '无需下单。')),
    current ? el('p',{class:'habit-warning'},'已有一条进行中的练习。换成新练习后，旧记录仍可单独回看。') : null,
    notice,el('div',{class:'habit-controls'},[once,save])
  ]);
  dialog.append(form);
  dialog.showModal();
}

// Summary of saved activity only. A blank day does not describe execution quality.
export function practiceActivity(el, {days,daily,total,activeDays}) {
  const peak = Math.max(1,...daily.values());
  return el('div',{class:'practice-activity'},[
    el('p',{},total ? '近 7 天记录 ' + total + ' 次，分布在 ' + activeDays + ' 天。' : '近 7 天没有记录。没遇到时可以留空。'),
    total ? el('ol',{'aria-label':'每天主动记录的次数'},days.map((day,i)=>{
      const n = daily.get(day);
      return el('li',{'aria-label':day + (n ? ' 记录 ' + n + ' 次' : ' 无记录')},[
        el('span',{},n || '—'), el('i',{style:'--height:' + (n/peak*100) + '%'}),
        el('small',{},i===6 ? '今天' : formatDay(day))
      ]);
    })) : null
  ]);
}

export function habitLinks(el,icon,open,area) {
  let data;
  try { data = readHabits().data; } catch {
    if (area === 'home') return null;
    return plain(el,'无法读取练习 · 查看处理方法',()=>open('today'));
  }
  const current = activePlan(data);
  const history = data.plans.length > 0;
  if (!current && area === 'home') return null;
  const trading = area === 'trading';
  const links = el('div',{class:'habit-links'},[
    current ? plain(el,[icon('bookmark'),'继续练习',icon('arrow-right')],()=>open('today')) :
      plain(el,[icon('bookmark'),trading ? '选择练习' : '挑一个交易练习'],()=>open('new')),
    area !== 'home' && history ? plain(el,'练习回看 · 近 7 天',()=>open('week')) : null,
    trading ? plain(el,'30 天档案',()=>open('month')) : null
  ]);
  if (!trading) return links;
  return el('section',{class:'practice-summary'},[
    el('h3',{},[icon('activity'),'我的交易练习']),
    history ? practiceActivity(el,practiceWindow(data,7)) :
      el('p',{},'选一个想改变的习惯。遇到时记一次，7 天后回看。'),
    links
  ]);
}

const ideas = {
  rushed:'把要核对的事放在屏幕旁边。下次一着急，先停下来读一遍。',
  forgot:'把提醒放到你最先看到的地方，例如写在原计划的第一行。',
  hard:'下次只做第一步。试着把动作缩短到一句话。',
  unclear:'把触发点换成一个能看见的瞬间，如手指移到确认键时。',
  interrupted:'先记下停在哪一步。回来后从这一步继续核对。'
};
function feedback({common,leading,counts,events}) {
  if (!events.length) return '这段时间没有相关记录。没有遇到就留空，无需为了练习而交易。';
  if (leading.length>1) return '有几种困难一样常见。' + leading.map(k=>'“'+reasons[k]+'”').join('、') + '各有 ' + common[1] + ' 次。挑最近遇到的一种，先解决这一步。';
  if (common) return '在做了一部分或没做到的记录里，有 ' + common[1] + ' 次选了“' + reasons[common[0]] + '”。' + ideas[common[0]];
  if (counts.part || counts.missed) return '回想最近一次停在了哪里。下一次把最难的那一步单独拿出来试。';
  if (counts.done) return '回想一次做到的时刻，是什么让你及时想起这个动作？下次保留这个提醒。';
  return '这些记录都选了“记不清”，暂时无法判断有没有做过。下次方便时可以当场记一笔。';
}

function eventForm(el,plan,save,existing = null) {
  const today = localDay();
  const day = el('input',{type:'date',required:true,min:plan.from,max:plan.to && plan.to < today ? plan.to : today,
    value:existing?.day || plan.to || today});
  const reason = el('select',{},choices(el,{'':'不填写',...reasons},existing?.reason));
  const preview = el('p',{class:'habit-preview',role:'status'});
  const error = el('p',{role:'alert'});
  let outcome = existing?.outcome;
  const id = existing?.id || uid();
  const submit = el('button',{type:'submit',class:'habit-main'},existing ? '保存修改' : '保存这次记录');
  const buttons = Object.entries(outcomes).map(([key,label]) =>
    plain(el,label,()=>{
      if (!plan.to) {
        day.max = localDay();
        if (!outcome && !existing) day.value = day.max;
      }
      outcome = key; refresh();
    },'habit-choice'));
  const noEvent = plain(el,'今天没遇到',()=>{
    outcome = null;
    reason.value = '';
    refresh();
    preview.textContent = '这次不新增记录。下次自然遇到再试。';
  });
  const more = el('div',{class:'habit-more'},[
    el('div',{class:'habit-fields'},[
      el('label',{},['发生日期',day]),el('label',{},['遇到的困难（可选）',reason])
    ]),preview
  ]);
  function refresh() {
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(Object.keys(outcomes)[i] === outcome)));
    submit.disabled = !outcome;
    submit.hidden = !outcome;
    more.firstChild.hidden = !outcome;
    preview.textContent = outcome ? '待保存　' + [day.value,outcomes[outcome],reasons[reason.value]].filter(Boolean).join(' · ') : '';
  }
  day.oninput = reason.onchange = refresh;
  refresh();
  return el('form',{class:'habit-form',autocomplete:'off',onsubmit:async e=>{
    e.preventDefault();
    if (submit.disabled || !outcome) return;
    submit.disabled = true;
    try {
      await save({type:existing?'edit':'add',plan:plan.id,id,day:day.value,outcome,reason:reason.value});
    } catch (err) {
      error.textContent = errorText(err);
      submit.disabled = false;
    }
  }},[
    el('div',{class:'habit-row'},[el('h3',{},existing ? '修改这次记录' : '上一次遇到时，做到了吗？'),existing || plan.to ? null : noEvent]),
    el('div',{class:'habit-choices',role:'group','aria-label':'执行情况'},buttons),
    more,error,submit,el('small',{},'只在点击保存后记入本机，未加密。没有下单也可以记录。')
  ]);
}
function weekPanel(el,week) {
  const {plan,days,events,counts} = week;
  const simpler = !plan.to && (counts.part || counts.missed) ? original(plan).smaller : null;
  return el('section',{class:'habit-week'},[
    el('div',{class:'habit-row'},[
      el('h3',{},'近 7 天 · ' + events.length + ' 次记录'),
      el('small',{},formatDay(days[0]) + ' – ' + formatDay(days[6]))
    ]),
    el('div',{class:'habit-days','aria-label':'各日记录次数'},days.map((day,i)=>{
      const n = week.daily.get(day);
      return el('div',{class:(n?'has-event ':'')+(i === 6?'is-today':''),'aria-label':day + (n?' 记录 '+n+' 次':' 无记录')},[
        el('small',{},i === 6?'今天':formatDay(day)),el('strong',{},n || '–')
      ]);
    })),
    events.length ? el('div',{class:'habit-counts'},Object.entries(outcomes).map(([key,label]) =>
      el('div',{},[el('span',{},label),el('strong',{},counts[key])]))) : null,
    el('div',{class:'habit-advice'},[
      el('p',{},feedback(week)),
      simpler ? el('p',{},[el('strong',{},'可以改成　'),simpler]) : null
    ])
  ]);
}

export function habitView(el,icon,{tab,openTool,setRoute,focusSection}) {
  const root = el('section',{class:'habits',tabindex:'-1'});
  let snapshot,filter = '',message = '';
  let page = tab;
  function switchPage(next) {
    page=next; filter=''; reload();
    root.querySelector('.habit-tabs [aria-pressed=true]')?.focus({preventScroll:true});
  }
  const reload = () => {
    message = '';
    try { snapshot = readHabits(); }
    catch (err) {
      root.replaceChildren(el('div',{class:'habit-card'},[
        el('h2',{},'暂时无法读取练习'),el('p',{role:'alert'},errorText(err)),
        el('p',{},'请检查浏览器权限或使用自己的有效备份。不会用空记录覆盖当前数据。'),
        plain(el,'重新读取',reload),plain(el,'隐私与备份',()=>setRoute('privacy'))
      ]));
      return;
    }
    render();
  };
  // Bind each operation to the snapshot used to draw its controls.
  function render(move = false) {
    const {raw,data} = snapshot, active = activePlan(data);
    const header = el('header',{class:'workspace-head'},[
      el('h2',{},'我的交易练习'),plain(el,'返回交易改善',()=>setRoute('trading'))
    ]);
    const week = page==='week', month = page==='month';
    const tabs = el('div',{class:'habit-tabs',role:'group','aria-label':'查看练习'},
      [['today','当前练习'],['week','近 7 天回看'],['month','30 天档案']].map(([key,label])=>
        el('button',{'aria-pressed':page===key,onclick:()=>{if(page!==key) switchPage(key);}},label)));
    const status = el('p',{role:'status',class:'habit-result'},message);
    message = '';
    const error = el('p',{role:'alert'});
    const create = (plan,small = false) => openHabitEditor(el,plan ? original(plan) : null,()=>{
      switchPage('today');
      statusNote('新练习已保存在本机。下一次从首页点「继续练习」就能找到。');
    },{small,expected:raw});
    function statusNote(text) {
      const node = root.querySelector('.habit-result');
      if (node) { node.textContent = text; focusSection(root); }
    }
    async function change(command,success) {
      snapshot = await updateHabits(raw,command);
      message = success;
      if (!snapshot.data.plans.some(p=>p.topic === filter)) filter = '';
      render(true);
    }
    const destructive = (label,question,command,success) => plain(el,label,async()=>{
      if (!confirm(question)) return;
      try { await change(command,success); }
      catch (err) { error.textContent = errorText(err); focusSection(root); }
    },'habit-link habit-remove');
    const finish = plan => destructive('结束练习','结束当前练习？已有记录保留在回看中。',
      {type:'finish',plan:plan.id},'已结束本轮练习。可以在回看中查看或删除。');
    const edit = (p,row) => {
      const dialog = modal(el,'修改这次记录');
      dialog.append(plain(el,'取消',()=>dialog.close()),el('h3',{},p.action),
        eventForm(el,p,async cmd=>{await change(cmd,'已修改这次记录。');dialog.close();},row));
      dialog.showModal();
    };
    const addPast = p => {
      const dialog = modal(el,'补记这轮练习');
      dialog.append(plain(el,'取消',()=>dialog.close()),el('h3',{},p.action),
        eventForm(el,p,async cmd=>{await change(cmd,'已补记一次。');dialog.close();}));
      dialog.showModal();
    };
    const planCopy = p => el('div',{class:'habit-copy'},[
      el('div',{class:'habit-row'},[
        el('strong',{},practice[p.topic].label),
        el('small',{},p.to ? p.from+' 至 '+p.to : p.from+' 开始 · 进行中')
      ]),
      el('p',{},p.cue),el('h3',{},p.action)
    ]);
    const review = round => {
      const p = round.plan;
      const items = round.all.sort((a,b)=>b.day.localeCompare(a.day));
      return el('article',{class:'habit-card habit-round',id:'round-'+p.id},[
        planCopy(p),weekPanel(el,round),
        el('div',{class:'habit-controls'},p.to ?
          [plain(el,'再练一次',()=>create(p)),plain(el,'补记这轮',()=>addPast(p))] :
          [plain(el,'原样继续',()=>{page='today';filter='';render(true);},'habit-main'),
           plain(el,'把动作改小',()=>create(p,true),'secondary'),finish(p)]),
        el('details',{class:'habit-history'},[
          el('summary',{},'本轮全部记录 · '+items.length+' 次'),
          ...items.map(e=>el('div',{class:'habit-entry'},[
            el('div',{},[el('small',{},e.day),el('p',{},[outcomes[e.outcome],reasons[e.reason]].filter(Boolean).join(' · '))]),
            plain(el,'修改',()=>edit(p,e)),
            destructive('删除','只删除这一次记录？无法撤销。',{type:'deleteEvent',plan:p.id,id:e.id},'已删除这条记录。')
          ])),
          el('small',{},'含近 7 天以外的记录。删除整轮也会删除它的所有记录。'),
          destructive('删除整轮练习','永久删除这轮练习及其 '+items.length+' 次记录？无法撤销。',{type:'deletePlan',plan:p.id},'已删除整轮练习和关联记录。')
        ])
      ]);
    };
    const empty = el('article',{class:'habit-card'},[
      el('h3',{},week || month ? '这段时间没有相关记录' : '选一个想改变的交易习惯'),
      el('p',{},'从你最熟悉的一个情境开始。一次只保留一条进行中的练习。'),
      plain(el,'挑一个交易练习',()=>create(null),'habit-main')
    ]);
    let content;
    if ((week || month) && data.plans.length) {
      const period = practiceWindow(data,month?30:7,new Date(),filter);
      const showWeek = plan=>{
        page='week';filter=plan.topic;render();
        const history = document.getElementById('round-'+plan.id).querySelector('details');
        history.open = true;
        focusSection(history.querySelector('summary'));
      };
      const options = Object.fromEntries(data.plans.map(p=>[p.topic,labels[p.topic]]));
      const select = el('select',{'aria-label':'按情境筛选',onchange:e=>{
        filter=e.target.value;render();root.querySelector('select')?.focus();
      }},choices(el,{'':'全部情境',...options},filter));
      content = [
        el('div',{class:'habit-filter'},[
          el('small',{},month?'按本机日期看最近 30 天，每轮分开回顾。':'按本机日期看今天和此前六天。每轮单独统计，空白不代表没做到。'),
          select
        ]),
        ...(month ? monthPanel(el,period,{planCopy,create,showWeek,setRoute}) : [...period.rounds.values()].map(review))
      ];
    } else if (!active || week) content = [empty];
    else {
      const suggestion = original(active);
      const tool = resetTools.find(t=>t.id === (suggestion.tool || assessmentMap[active.topic].tool));
      content = [
        el('article',{class:'habit-card'},[
          planCopy(active),
          suggestion.check ? el('details',{class:'habit-check'},[
            el('summary',{},'这一步怎样才算做到？'),el('p',{},suggestion.check)
          ]) : null,
          el('div',{class:'habit-controls'},[
            plain(el,[icon('arrow-up-right'),'打开'+tool.title],()=>openTool(tool.id)),
            plain(el,'调整练习',()=>create(active)),finish(active)
          ])
        ]),
        el('section',{class:'habit-card'},[eventForm(el,active,async cmd=>{
          await change(cmd,'已记下这一次。'+(cmd.outcome === 'unknown' ? '记不清已单独列出。' :
            cmd.reason && cmd.outcome !== 'done' ? ideas[cmd.reason] : '可到「近 7 天回看」核对或修改。'));
        })])
      ];
    }
    root.replaceChildren(header,tabs,status,error,...content,
      el('small',{class:'habit-foot'},'仅统计你主动保存的经历。练习和独立工具分开记录，不提供买卖信号。当前浏览器最多保留 100 轮、1000 次记录。'),
      plain(el,'隐私与备份',()=>setRoute('privacy')));
    if (move) focusSection(root);
  }
  reload();
  return root;
}
