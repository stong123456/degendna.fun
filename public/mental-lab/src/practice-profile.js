import { outcomes, reasons } from './habit-store.js';
import { practice } from './trading-practice.js';

const experiments = {
  rushed:['把确认键前的动作固定下来','手指移到确认键时，先移开手，读一遍原来的约定。','有没有在点击前停下来读，而非事后才想起？'],
  forgot:['把提醒挪到第一眼能看到的地方','把约定写在原计划的第一行，每次打开时先读这一行。','在情境发生前看到提醒了吗？'],
  hard:['把动作缩到一步','保留原来的触发点，只做最先能独立完成的一步。','这一步能在现场独立做完吗？'],
  unclear:['把模糊的感觉换成看得见的动作','将“我焦虑时”换成“我第二次打开同一条消息时”这样的具体瞬间。','只看行为记录，能说出这一刻有没有发生吗？'],
  interrupted:['先标出断点，再离开','被打断时给最后核对的一项做个记号，回来先从记号处复查。','回来后是否从断点继续，而非跳过还没核对的内容？']
};

export function coaching(round) {
  const {counts:c,leading,common} = round;
  const incomplete = c.part + c.missed;
  if (!incomplete && !c.done)
    return ['暂时没有可判断的经历','只记得情境，想不起动作是否完成。下次方便时，当场记下做到了哪一步。','仍然记不清就保留空白。'];
  if (!incomplete)
    return ['先保留上次用过的提醒','回想一次做到的时刻，把当时起作用的提示放回原处。先别加难度。','下次还能在同一个时点想起这一步吗？'];
  if (!leading.length)
    return ['先找出动作停在哪一步','选最近一次没有做完的经历，把当时做到哪、从哪一步开始偏离分开写。','下次记录时可选一个最接近的困难，不确定可以留空。'];
  const why = leading.map(k=>'「'+reasons[k]+'」').join('、');
  const evidence = '在 '+incomplete+' 次部分完成或没做到的经历中，'+why+(leading.length>1?'各':'')+'出现 '+common[1]+' 次。';
  if (leading.length>1)
    return ['挑最近发生的一种困难，先改一步',evidence,leading.map(k=>reasons[k]+'时，'+experiments[k][1]).join(' ')];
  const [title,step,check] = experiments[leading[0]];
  return [title,evidence+step,check];
}

// A draft for manual review. Never include free text, dates, item answers or IDs.
export function coachDraft({plan,counts,obstacles}) {
  const summary = Object.entries(outcomes).map(([key,label])=>label+counts[key]+'次').join('，');
  const why = Object.entries(obstacles).map(([key,n])=>reasons[key]+n+'次').join('，');
  return '我想复盘「'+practice[plan.topic].label+'」这个情境。近30天这一轮练习的自记次数为'+summary+'。'+
    (why?'部分完成或没做到时记录的困难有'+why+'。':'')+
    '请先问我一个具体问题，确认当时的触发点和原计划。等我回答后，再帮我设计一个不需要下单的练习，明确什么时候做、做什么、如何核对。请别从次数推断人格、收益或交易方向。';
}

function promptEditor(el,round,setRoute) {
  const input = el('textarea',{rows:6,autocomplete:'off','aria-label':'可编辑的复盘提问'});
  input.value = coachDraft(round);
  const status = el('small',{role:'status'});
  input.oninput = ()=>{ status.textContent=''; };
  const copy = async()=>{
    if (!input.value.trim()) { status.textContent='请先填写提问。'; return; }
    try {
      await navigator.clipboard.writeText(input.value);
      status.textContent='已复制。可以自行粘贴，也可以只留给自己看。';
    } catch {
      input.focus(); input.select();
      status.textContent='未能自动复制，已选中文字，请手动复制。';
    }
  };
  return el('details',{class:'habit-history'},[
    el('summary',{},'准备一段复盘提问'),el('div',{class:'habit-form'},[
      el('small',{},'草稿只带情境名称和本轮次数。可自行删改，离开此页会清空。复制会写入系统剪贴板，共用设备请谨慎。'),
      input,status,
      el('div',{class:'habit-controls'},[
        el('button',{class:'secondary',onclick:copy},'复制提问'),
        el('button',{class:'habit-link',onclick:()=>setRoute('xiaojing')},'打开小镜 AI')
      ]),
      el('small',{},'打开小镜不会带上草稿。配置在线模型后，粘贴并发送的内容会交给所选模型。请删掉姓名、账号和具体金额。')
    ])
  ]);
}

export function monthPanel(el,period,{planCopy,create,showWeek,setRoute}) {
  const {daily,days,total,activeDays,rounds} = period;
  const entries = [...rounds.values()].filter(r=>r.events.length);
  const cards = entries.map(r=>{
    const {plan,counts,events} = r;
    const [title,step,check] = coaching(r);
    return el('article',{class:'habit-card profile-round'},[
      planCopy(plan),
      el('div',{class:'habit-row'},[
        el('h3',{},'本轮在这 30 天里'),el('small',{},r.daily.size+' 天 · '+events.length+' 次')
      ]),
      el('div',{class:'habit-counts'},Object.entries(outcomes).map(([k,label])=>
        el('div',{},[el('span',{},label),el('strong',{},counts[k])]))),
      el('div',{class:'habit-advice'},[
        el('strong',{},title),el('p',{},step),el('p',{},check)
      ]),
      el('div',{class:'habit-controls'},[
        el('button',{class:'habit-main',onclick:()=>create(plan,!plan.to && !!(counts.missed || counts.part))},
          plan.to?'以这轮为起点再练':'调整下一轮'),
        el('button',{class:'habit-link',onclick:()=>showWeek(plan)},'核对本轮记录')
      ]),
      promptEditor(el,r,setRoute)
    ]);
  });
  return [
    el('section',{class:'habit-card profile-summary'},[
      el('div',{class:'habit-row'},[
        el('h3',{},'30 天行为档案'),el('small',{},days[0]+' 至 '+days.at(-1))
      ]),
      el('p',{}, total ? [el('strong',{},activeDays+' 天'),' 留下了 ',el('strong',{},total+' 次'),'记录，涉及 '+entries.length+' 轮练习。'] :
        '这段时间没有相应记录。遇到情境时再记即可，无需为练习下单。'),
      total ? el('div',{class:'profile-days',role:'list','aria-label':'每天主动记录的次数'},days.map((day,i)=>
        el('div',{role:'listitem',class:daily.get(day)?'recorded':'','aria-label':day+' '+daily.get(day)+' 次'},[
          el('small',{},i===29?'今天':day.slice(5).replace('-','/')),
          el('strong',{},daily.get(day)||'–')
        ]))) : null,
      el('small',{},'只看你主动记录的次数。空白表示没记录，不能用来判断有无交易或是否完成。')
    ]), ...cards
  ];
}
