import { assessmentMap } from './assessments.js';
import { resetTools } from './reset.js';

// Stage order is independent of topic registration and existing report codes.
export const stages = [
  ['下单前', ['fomo', 'signals']],
  ['持仓中', ['capital', 'holding']],
  ['交易后', ['loss', 'winning']],
  ['日常', ['execution', 'marketbound']]
];

export const practice = {
  fomo: {
    label: '怕错过机会', icon: 'users',
    cue: '看到别人晒收益，我也想马上参与。',
    action: '先看一遍原来的计划，找出还没有核对的那一项。',
    smaller: '只问一句「这件事原本在计划里吗？」'
  },
  signals: {
    label: '跟着消息走', icon: 'newspaper',
    cue: '几个群都在转，我开始相信这条消息。',
    action: '顺着一条转发找到原文，看发布者到底确认了什么。',
    smaller: '先找一下最早的发布日期。找不到就标为待核实。'
  },
  capital: {
    label: '资金和杠杆', icon: 'wallet',
    cue: '几笔投入加起来，我已经说不清用了多少。',
    action: '先列出已经占用的资金，核对近期食宿和还款是否有保障。',
    smaller: '先确认最近到期的一笔必要开支有没有着落。',
    note: '若基本开支已经受影响，优先寻求现实帮助或正规债务支持。未使用杠杆可以跳过相关题。'
  },
  holding: {
    label: '纠结要不要退出', icon: 'scale',
    cue: '看着成本价，我忘了最初为什么持有。',
    action: '把当初的理由和现在的理由各写一句，找出变化的地方。',
    smaller: '暂时不看盈亏，回想一条最初的参与理由。'
  },
  loss: {
    label: '亏损后想扳回', icon: 'life-buoy',
    cue: '刚有亏损，我就想马上再来一次。',
    action: '先暂停新的决定，把当时知道的事实和事后才知道的事分开。',
    smaller: '先说出一条当时就知道的事实。'
  },
  winning: {
    label: '盈利后加快节奏', icon: 'timer',
    cue: '刚赚到钱，我想省掉平时的检查。',
    action: '先回顾一次顺利的决定，分开写自己做过的事和意料之外的变化。',
    smaller: '只找出自己刚才想略过的那一步。'
  },
  execution: {
    label: '临时改计划', icon: 'list-checks',
    cue: '行情一变，我就想改掉原来的安排。',
    action: '先对照原计划，写下一条新事实，再单独写下此刻的感受。',
    smaller: '只问一句「和之前相比，我新知道了什么？」'
  },
  marketbound: {
    label: '反复刷行情', icon: 'clock-3',
    cue: '明明刚关掉行情，我又想点开。',
    action: '先说清这次要查什么，给下一件生活小事留出完整的时间。',
    smaller: '先问一句「这次打开，是为了处理哪件事？」'
  }
};

export const isTrading = a => a.id === 'trading' || a.category === '交易专题';

export function tradingView(el, icon, { selected, select, start, openTool, setRoute, habitNav, plan }) {
  const buttons = new Map();
  const panel = el('article', {class: 'practice-card', id: 'practice-card'});
  const choices = el('div', {class: 'practice-choices', role: 'group', 'aria-label': '选择交易情境'},
    stages.map(([stage, ids]) => el('div', {class: 'practice-stage'}, [
      el('strong', {}, stage),
      ...ids.map(id => {
        const {label, icon: symbol} = practice[id];
        const button = el('button', {
          'aria-controls': 'practice-card', 'data-topic': id,
          onclick: () => {
            select(id);
            show(id);
            // Keep the chosen situation in view alongside its response on compact screens.
            if (panel.getBoundingClientRect().top > window.innerHeight - 200) {
              choices.scrollIntoView({block:'start'});
            }
          }
        }, [icon(symbol), el('span', {}, label)]);
        buttons.set(id, button);
        return button;
      })
    ])));

  function show(id) {
    for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(id === key));
    const topic = assessmentMap[id], step = practice[id];
    const tool = resetTools.find(t => t.id === topic.tool);
    const instruction = el('p', {class: 'practice-action', 'aria-live': 'polite'}, step.action);
    let smaller = false;
    const toggle = el('button', {class: 'practice-toggle', onclick: () => {
      smaller = !smaller;
      instruction.textContent = smaller ? step.smaller : step.action;
      toggle.textContent = smaller ? '换回原来的做法' : '试个更小的动作';
    }}, '试个更小的动作');
    panel.replaceChildren(
      el('div', {'aria-live': 'polite', 'aria-atomic': 'true'}, [
        el('small', {class:'topic-label'}, [icon(step.icon),topic.title]),
        el('h3', {}, step.cue),
        el('div', {class: 'practice-step'}, [el('b', {}, '我可以先做什么'), instruction,
          el('div',{class:'practice-tools'},[
            toggle,
            el('button',{class:'habit-link',onclick:()=>plan(id,smaller)},'设为我的练习')
          ])]),
        step.note ? el('p', {class: 'practice-note'}, step.note) : null
      ]),
      el('div', {class: 'practice-actions'}, [
        el('button', {class: 'primary', onclick: () => start(id)}, '开始自查 · ' + topic.items.length + ' 题'),
        el('button', {class: 'secondary', onclick: () => openTool(tool.id)}, '打开' + tool.title)
      ]),
      el('p', {class: 'practice-meta'}, topic.scope + ' · 约 ' + topic.minutes + ' 分钟 · 可跳题，默认不保存')
    );
  }
  show(selected);
  const full = assessmentMap.trading;
  return el('section', {class: 'trading-workspace'}, [
    el('header', {class: 'workspace-head'}, [
      el('div', {}, [
        el('h2', {}, '交易改善'),
        el('p', {}, '选一个情境练习，或用约 ' + full.minutes + ' 分钟回顾' + full.scope + '。')
      ]),
      el('button', {class: 'practice-jump full-trading', onclick: () => start(full.id)}, [
        '综合自查 · ' + full.items.length + ' 题', icon('arrow-up-right')
      ])
    ]),
    el('div',{class:'practice-desk'},[
      el('button',{class:'pretrade-start',onclick:()=>setRoute('pretrade')},[
        el('strong',{},[icon('list-checks'),'交易前检查']),
        el('span',{},'4 个问题，先看看是什么在催你行动。'),
        el('b',{},['开始检查',icon('arrow-right')])
      ]),
      habitNav
    ]),
    el('h3',{class:'situations-title'},'选择交易情境'),
    el('div',{class:'practice-split'},[choices,panel]),
    el('button', {class: 'practice-link open-mental', onclick: () => setRoute('library')}, [
      icon('heart-pulse'),
      el('span', {}, [el('strong', {}, '心理自测'), el('small', {}, '睡眠、情绪、压力和生活中的关系')]),
      icon('arrow-up-right')
    ]),
    el('p', {class: 'practice-note'}, '成人原创自查，尚未经临床验证。练习无需下单，不提供买卖判断。')
  ]);
}
