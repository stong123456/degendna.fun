import { resetTools } from './reset.js';

// Page-local reflection only. Priorities determine reading order, never a score.
export const checks = [
  ['funds','这次可能动用哪笔钱？',[
    ['free','已划出的闲置资金'], ['essential','生活费或还款的钱'],
    ['borrowed','借款或未获同意的共用资金'], ['unsure','还没分清']
  ]],
  ['urge','什么最让你想现在行动？',[
    ['plan','事先写下的条件出现了'], ['chase','怕追不上这波行情'],
    ['recover','想把亏损赚回来'], ['hot','刚赢了，想趁热加码']
  ]],
  ['limits','不看行情，你能说清哪两件事？',[
    ['both','什么情况推翻判断、最多能承受多少损失'],
    ['noLimit','只知道什么情况会推翻判断'],
    ['noExit','只知道自己能承受多少损失'], ['neither','两件都说不清']
  ]],
  ['state','此刻能专心核对细节吗？',[
    ['steady','可以慢慢核对'], ['tired','缺觉或分心，容易看错'],
    ['agitated','情绪很强，停不下来']
  ]]
];

const boundaries = {
  title:'先把两条边界写全', tool:'decision', topic:'execution',
  action:'关掉下单面板，在纸上补全两句。“出现 ___，我会重新评估原判断。”“即使出现滑点和额外费用，我能承担的损失上限是 ___。”',
  verify:'只写“看情况”不算写清楚。把条件换成旁人也能核对的事实，别把计划中的退出价当成损失保证。'
};

const guidance = {
  essential:{
    title:'先保住生活费和还款安排', tool:'support',
    action:'暂停新增风险。把下次收入前必须支付的房租、吃饭、医疗和还款逐项列出，单独留好。不要指望下一笔盈利填缺口。',
    verify:'如果支出已受影响，今天就找可信任的人一起核对账单，并联系当地正规债务咨询或生活援助服务。'
  },
  borrowed:{
    title:'先停下，厘清钱的归属', tool:'support',
    action:'别把借款或未获同意的共用资金放进这次计划。分开列出钱属于谁、何时要归还、谁会承担损失。',
    verify:'如果已经动用，先与相关人或可信任的专业人士核对责任和偿还安排。不要再借一笔来补。'
  },
  unsure:{
    title:'先分清哪些钱不能动', tool:'decision',
    action:'把必要支出、还款和他人的钱逐项划出来。账户里的可用余额不能直接当作可承担的损失。',
    verify:'假设这笔钱全部损失，下期账单、日常开销和对他人的承诺能否照常兑现？答不清就先暂停。'
  },
  agitated:{
    title:'先打断停不下来的节奏', tool:'support',
    action:'关掉快捷下单入口，保留必要的风险提醒。离开刺激源，联系一个可信任的人，告诉对方你需要陪伴。',
    verify:'如果反复无法停下，或已经影响睡眠和生活，尽快找当地专业支持。不要靠再做一笔让情绪平复。'
  },
  tired:{
    title:'先结束分心操作', tool:'pause', topic:'marketbound',
    action:'先放下这次新决定，保留必要提醒。把要核对的事项写下来，休息后再从第一项开始读。',
    verify:'如果仍要来回读几次才能看清方向、单位和数量，就继续休息，别用熟悉感替代核对。'
  },
  recover:{
    title:'把回本目标从下一次判断里拿掉', tool:'review', topic:'loss',
    action:'先关闭盈亏显示。另起一行，只写上一笔结束后出现的新事实。亏了多少、多久想赚回，都不能充当新证据。',
    verify:'假设上一笔刚好打平，你还会给出同样的理由吗？如果会改变，就把这次冲动留在复盘里。'
  },
  chase:{
    title:'别让倒计时替你做决定', tool:'information', topic:'fomo',
    action:'暂时关掉群聊，写下最初的消息来源和一条能推翻它的证据。转发次数再多，也可能只有同一个源头。',
    verify:'删掉“马上”“最后机会”和涨幅后，还剩什么可独立核实的事实？找不到就停止追着消息刷新。'
  },
  hot:{
    title:'把刚才的盈利和原规则分开', tool:'decision', topic:'winning',
    action:'把盈利前写下的频率和风险边界拿出来，圈出这次临时放宽的地方。把改规则的讨论留到固定复盘时间。',
    verify:'如果唯一的新理由是刚才赚到了，今天并没有得到支持改规则的新证据。'
  },
  neither:boundaries,
  noLimit:{...boundaries,title:'先补上能承受的损失上限',topic:'capital'},
  noExit:{...boundaries,title:'先说明什么会推翻你的判断',topic:'holding'}
};

export function reflect(answers) {
  const selected = checks.map(([key,,options]) =>
    options.find(([id]) => id === answers[key])).filter(Boolean);
  const concerns = Object.keys(guidance).flatMap(id => {
    const choice = selected.find(([value]) => value === id);
    return choice ? [{id, evidence:choice[1], ...guidance[id]}] : [];
  });
  const unanswered = checks.filter(([key,,options])=>!options.some(([id])=>id===answers[key])).map(([,question])=>question);
  return {concerns, answered:selected.length, missing:unanswered.length, unanswered};
}

export function pretradeView(el,{setRoute,openTool,openPractice,focusSection}) {
  const root = el('section',{class:'habits pretrade',tabindex:-1});
  const answers = {};
  const header = el('header',{class:'workspace-head'},[
    el('h2',{},'交易前检查'),
    el('button',{class:'habit-link',onclick:()=>setRoute('trading')},'返回交易改善')
  ]);
  const button = (label,onclick,main=false) =>
    el('button',{class:main?'habit-main':'habit-link',onclick},label);
  function showQuestions(move) {
    const progress = el('small',{role:'status'});
    const warnings = new Map();
    const review = button('看下一步',showResult,true);
    function refresh() {
      const {answered,concerns} = reflect(answers);
      progress.textContent = '已核对 ' + answered + ' / ' + checks.length;
      review.disabled = !answered;
      for (const [key,warning] of warnings) {
        const urgent = concerns.find(c=>!c.topic && c.id===answers[key]);
        if (warning.dataset.id === (urgent?.id || '')) continue;
        warning.dataset.id = urgent?.id || '';
        warning.replaceChildren(...(urgent ? [el('strong',{},urgent.title),el('p',{},urgent.action),
          button('现在看下一步',showResult)] : []));
      }
    }
    const fields = checks.map(([key,question,options],i)=>{
      const warning = el('div',{role:'alert',class:'pretrade-alert'});
      warnings.set(key,warning);
      const buttons = options.map(([value,label]) => el('button',{
        class:'habit-choice','aria-pressed':answers[key]===value, 'data-choice':value,
        onclick:()=>{
          if (answers[key]===value) delete answers[key];
          else answers[key]=value;
          for (const b of buttons) b.setAttribute('aria-pressed',String(b.dataset.choice===answers[key]));
          refresh();
        }
      },label));
      return el('div',{class:'pretrade-field',role:'group','aria-label':question},[
        el('h3',{},[el('span',{},'0'+(i+1)),question]),
        el('div',{class:'pretrade-options'},buttons),warning
      ]);
    });
    refresh();
    root.replaceChildren(header,
      el('p',{class:'pretrade-intro'},'按眼下的情况选。每项可跳过，再点取消。只在本页使用，离开即清空。'),
      el('article',{class:'habit-card'},[...fields,el('div',{class:'habit-row'},[progress,review])]),
      el('small',{},'只帮你核对决策过程，不判断交易是否安全或值得做。'));
    if (move) focusSection(root);
  }
  function showResult() {
    const {concerns,missing,unanswered} = reflect(answers);
    const [first,...others] = concerns;
    const tool = resetTools.find(t=>t.id===(first?.tool||'pause'));
    const reset = () => { for (const key of Object.keys(answers)) delete answers[key]; showQuestions(true); };
    root.replaceChildren(header,el('article',{class:'habit-card pretrade-result'},[
      el('div',{class:'habit-copy'},[
        el('strong',{},first ? '你选了「'+first.evidence+'」' : '先找一条反对自己的证据'),
        el('h3',{},first?.title || (missing?'还有没核对的条件':'试着推翻刚才的理由')),
        el('p',{},first?.action || '假设明天发现这次判断错了，最可能漏掉了什么？写出一个能查证的事实，标出它的来源。')
      ]),
      el('p',{},first?.verify || '把事实和自己的解释分开。只有支持判断的理由时，再检查有没有忽略相反的信息。'),
      ...others.map(c=>el('div',{class:'pretrade-also'},[
        el('small',{},'你也选了「'+c.evidence+'」'),el('h3',{},c.title),el('p',{},c.action),
        !c.topic ? el('p',{},c.verify) : null
      ])),
      missing ? el('div',{class:'pretrade-also'},[
        el('small',{},'有 '+missing+' 项未核对，不作推断。'),
        ...unanswered.map(question=>el('p',{},question))
      ]) : null,
      el('small',{},'本次检查不构成交易许可或买卖建议。'),
      el('div',{class:'habit-controls'},[
        button('打开'+tool.title,()=>openTool(tool.id),true),
        first?.topic ? button('练习这一项',()=>openPractice(first.topic)) : null,
        button('修改选择',()=>showQuestions(true)),button('重新检查',reset)
      ])
    ]));
    focusSection(root);
  }
  showQuestions(false);
  return root;
}
