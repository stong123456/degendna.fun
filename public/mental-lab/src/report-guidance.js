import { assessmentMap } from './assessments.js';
import { financialOrder } from './scoring.js';
import { tradingRule } from './trading-guidance.js';
import { mentalPrompt } from './mental-guidance.js';
import { plainFacet } from './plain-reflections.js';
import { moduleGuides } from './result-insights.js';

// Only two independently endorsed items may trigger a paired reading.
// Do not infer a time sequence, a cause, or the result of any transaction.
const pairs = [
  ['fm4','fm5','改计划和跳过核查都出现过。先把“改了什么”和“还缺哪项检查”写在同一张纸上，防止两步一起被略过。'],
  ['fm1','fm5','你既提到落后感，也提到没查完就行动。下次看见收益图，先离开群聊，回到原核查单。只看自己是否先完成核查。'],
  ['ls1','ls2','你同时提到了无计划再入场和为回本增加投入。复盘时把“有没有新理由”和“是否超出原限额”分开检查，两项都要有事前记录。'],
  ['ls7','ls8','自责和睡前反复回想都出现过。把评价推迟到白天，睡前只记一条待核实的事实，不给自己下结论。'],
  ['mb2','mb4','你提到关掉后又重开，也提到推迟睡觉。先在准备休息的时段试一次，只保留必须响应的提醒。'],
  ['ex4','ex7','临时改动和只看盈亏同时出现。下次先写改动理由，等复盘时先遮住盈亏，检查原理由是否仍说得通。'],
  ['sg1','sg3','重复转发和转述失真都值得处理。先合并同源信息，再逐字核对原文中的关键动词。'],
  ['sg4','sg5','你提到了只搜支持材料和跳过相反依据。下一次只查一条反例，完整读完它引用的证据再下结论。'],
  ['cp4','cp5','你提到了仓位规模和受影响余额两处疑问。分别核对名义规模、保证金、哪些余额会被动用，任何一栏未知都保留为疑问。'],
  ['cp1','cp2','只看本次追加与重复计算备用金都出现过。按资金来源逐项去重，再看所有平台合并后的占用。'],
  ['hd3','hd4','回本愿望和更换持有理由都出现过。把成本价遮住，拿新理由与最初的条件逐条对照。'],
  ['hd8','hd9','你提到用后续上涨否定原决定，也提到因懊恼买回。下一次分开评估退出依据和再次参与的独立理由。'],
  ['wn2','wn6','你既提到盈利后觉得检查多余，也提到略过检查。把那一步重新放回决定之前，下一次按是否执行来复盘。'],
  ['tr3','tr25','回本冲动和增加操作次数都出现过。单独记录每次新增操作想解决的问题，检查其中有几次只剩下“想赚回来”。'],
  ['tr4','tr17','你提到了计划外增加投入和超出原定杠杆。分别核对两条事前边界，不能只看单次投入金额。'],
  ['tr1','tr33','你提到看到他人获利后着急，也提到买入不了解的资产。下一次先写清你仍不了解的部分，别用别人的收益替它作答。']
];

// A single occurrence of a financial impact is handled before all practice content.
const financialFollowup = {
  tr41: ['先核对最近到期的必要开支', '把食宿、医疗等开支按到期日列出，标出还没有着落的一项。别把未来盈利算进可用资金。', '“这周有一项必要支出需要先落实，能陪我核对可用资金和求助渠道吗？”', '最近一笔必要支出有确定来源了吗？若没有，今天就联系可信任的人或当地正规支持服务。'],
  cp8: ['今天先核对逾期还款', '确认到期日和当前欠付情况，通过正式渠道联系相关机构，了解可用的还款协助。不要等下一笔交易结果。', '“我没能按期还款，想核对当前欠付情况、接下来的时限和可以申请的协助。”', '是否确认了下一次联系的日期、需要的材料和现实支出的安排？尚未解决时，联系正规债务咨询服务。'],
  cp9: ['先恢复共同资金的授权边界', '列出原约定、实际用途和尚待确认的范围。若有威胁或控制风险，先联系安全的第三方，不要单独对质。', '“我想核对当时的约定和实际变化。新的共同资金安排先暂停，等双方确认范围。”', '共同责任人是否在安全条件下了解了变化？使用范围是否已明确，必要支出是否得到保障？'],
  tr49: ['把还款责任从交易预期里分离出来', '逐笔核对到期日、必要支出和已经确定的还款来源。把依赖继续获利的部分单列出来，尽早找正规渠道商量。', '“我需要核对接下来每笔到期安排。如果不依赖未来的盈利，现在还差哪一项？”', '每笔到期款是否有独立于市场表现的安排？遇到缺口时是否已联系正规支持渠道？'],
  tr47: ['先把涉及共同责任的事实列清楚', '核对原记录，分开写已经确认的事实和还待核实的部分。只在安全的情况下沟通，存在威胁时先寻求第三方协助。', '“这件事影响了我们的共同安排。我想先把确认过的事实和眼下需要处理的事分开说。”', '重要事实是否已核实？是否找到安全的沟通或协助方式？不要为完成这项建议冒险。'],
  tr43: ['先核对亏损前后的风险变化', '取出原始记录，把亏损前的约定和后来提高的部分分别列出，保留真实时间。没有旧记录时标为未知。', '“我想尽快追回损失，但没有新的依据支持放宽边界。我先停下临时增加风险的决定。”', '再次想追回损失时，是否先核对了原有边界？不以随后盈亏评价这一步。']
};
financialFollowup.ls3 = financialFollowup.cp7 = financialFollowup.tr41;
financialFollowup.tr50 = financialFollowup.tr51 = financialFollowup.tr47;

const boundaries = new Set('ls2 tr17 tr4 ex6 cp4 cp5 wn8 wn9 wn7'.split(' '));
const actions = new Set('fm5 tr33 tr27 sg7 sg8 ls1 ls5 tr7 hd9 ex4 ex5 wn6 mb4 mb7 mb9 fm8 tr39 ls9'.split(' '));
const rank = e => boundaries.has(e.id) ? 2 : actions.has(e.id) ? 1 : 0;
const byPriority = (a,b) => Number(boundaries.has(b.id)) - Number(boundaries.has(a.id))
  || b.value - a.value || rank(b) - rank(a);
const quote = e => '“' + e.text.replace(/。$/, '') + '” · ' + e.response;
const step = (when,title,text) => ({when,title,text});

function keepPractice(result) {
  const groups = result.domains.filter(d => d.kind === 'resource' && d.interpretable &&
    d.frequent >= 2 && d.frequent * 2 >= d.answered);
  const best = groups.flatMap(d => d.evidence.map(e => ({d,e}))).sort((a,b) => b.e.value - a.e.value)[0];
  return best ? {answer: quote(best.e), action: best.d.action, key: best.d.key} : null;
}

function protect(result, base) {
  const flags = result.notices.flatMap(n => n.evidence);
  const first = financialOrder.find(id => flags.some(e => e.id === id));
  if (!first) return base;
  const [title,action,example,check] = financialFollowup[first];
  return {...base, steps:[
    step('现在', title, action), step('开口示例', '按自己的处境改写', example),
    step('跟进', '核对现实安排', check)
  ], priority:title, priorityTool:'support'};
}

function chooseTrading(result) {
  const rows = result.domains.filter(d => d.kind === 'burden').flatMap(d =>
    d.evidence.filter(e => e.value > 0 && tradingRule(e.id)).map(e => ({...e, group:d})));
  const ordered = rows.sort(byPriority);
  const first = ordered[0];
  if (!first) return null;
  const rule = tradingRule(first.id);
  const substantial = ordered.filter(e => e.group.interpretable && e.value >= 2);
  const pair = pairs.find(([a,b]) => (first.id === a || first.id === b) &&
    substantial.some(e => e.id === a) && substantial.some(e => e.id === b));
  const companion = pair && substantial.find(e => e.id !== first.id && (e.id === pair[0] || e.id === pair[1]));
  const secondary = substantial.find(e => e.group !== first.group && e.group !== companion?.group && tradingRule(e.id) !== rule);
  const next = secondary && tradingRule(secondary.id);
  return {
    ...rule, primary:first, pair:companion ? {answer:quote(companion), text:pair[2]} : null,
    secondary:next ? {answer:quote(secondary), title:next.title, why:next.why, action:next.action, check:next.check} : null
  };
}

// Decorate the presentation only. Do not persist advice or change response counts.
export function withGuidance(result, base, {focus, professional, complete}) {
  if (professional) return {...base, priorityTool:'support'};
  if (result.notices.length) return protect(result, base);
  const module = assessmentMap[result.id];
  const trading = module.id === 'trading' || module.category === '交易专题';
  const trade = trading && chooseTrading(result);
  const mental = !trading && focus && mentalPrompt(result.id, focus.key);
  const keep = keepPractice(result);
  const guide = moduleGuides[result.id];

  if (!trade && !mental) {
    if (base.kind !== 'infrequent') return base;
    if (keep) {
      const d = result.domains.find(d => d.key === keep.key);
      return {...base, title:'先保留这项做法 · ' + d.label,
        guidance:{mode:'maintain', answer:keep.answer, key:d.key},
        steps:[step('下次遇到', '继续做这一步', plainFacet(result.id,d).step),
          step('具体示例','可以这样记录', '“这次我在什么情况下用到了这个办法？哪一步最容易做到，哪一步需要协助？”'),
          step('一周回看','只看当时的过程', guide.checkpoint)]};
    }
    return {...base, guidance:{mode:'general'}, steps:[
      step('自选练习','用一个熟悉的情境做准备',guide.exercise),
      step('示例','可以这样开始',guide.example),step('回看','核对是否有用',guide.checkpoint)
    ]};
  }
  const first = trade ? trade.primary : focus.evidence.reduce((a,b) => b.value > a.value ? b : a);
  const group = trade ? first.group : focus;
  const {title,example,check} = trade || mental;
  const action = trade ? trade.action : base.steps[0].text;
  const limited = !complete;
  const guidance = {
    mode:trading ? 'trading' : 'mental', id:first.id, key:group.key, answer:quote(first),
    why:trade?.why, fallback:trade?.fallback, topic:trade?.topic, pair:trade?.pair, secondary:trade?.secondary, keep,
    limited, rare:first.value === 1
  };
  const impact = result.context.filter(e => ['work','care','relations'].includes(e.id) && e.provided);
  const note = impact.length < 3 ? '单凭频率无法判断影响有多大。' : '这些频率不能用来推断原因。';
  const reasons = base.kind === 'some-impact' ? [...base.reasons] : [];
  reasons.push('依据“' + group.label + '”中这一项的实际回答。' + note);
  const evidence = [{id:first.id,text:first.text,value:first.value,response:first.response}];
  const protectedContext = base.kind === 'some-impact' || (base.kind === 'occasional' && first.value < 2);
  if (protectedContext) guidance.context = base.description;
  if (trade) reasons.push(boundaries.has(first.id)
    ? '涉及资金或风险边界的行为优先提示，即使它出现得较少。'
    : '先看报告的发生频率。同频时，优先列出已经出现的具体操作或日常中断。');
  return {...base, guidance, priority:trading ? title : base.priority, priorityTool:trade?.tool,
    title,
    description:'你对“' + first.text.replace(/。$/, '') + '”选择了“' + first.response + '”。' + note,
    evidence, reasons,
    steps:[step(trading?'下次遇到':'今天', title, action),
      step('示例',trading?'可以这样复盘':'可以这样开始',example),
      step(trading?'下次复盘':'一周回看',trading?'检查执行过程':'看这一步是否有帮助',check)],
    checkpoint:trading?'只核对行动有没有发生。没遇到相应情境就留空，记不清就标为未知。没做到时，下一次只试最小的一步，不用靠新增交易来验证。':base.checkpoint
  };
}

export function guidanceText(status) {
  const g = status.guidance;
  if (!g) return [];
  return [
    g.mode === 'general' ? '以下是可选的一般练习。' : g.answer, g.context,
    g.limited ? '仅针对已答项目，不作整体判断。' : '',
    g.rare ? '这项发生较少，单独保留作提醒。' : '',
    g.why, g.fallback && '如果一时做不到　' + g.fallback, g.pair && [g.pair.answer, g.pair.text].join('\n'),
    g.keep && ['值得保留的做法',g.keep.answer,g.keep.action].join('\n'),
    g.secondary && ['另一个值得处理的问题',g.secondary.answer,g.secondary.title,g.secondary.why,g.secondary.action,g.secondary.check].join('\n')
  ].filter(Boolean);
}


// Only editorial prompts go into the portable reminder. Exclude user answers,
// context, history, timestamps and any rehearsal choices made in the browser.
export function actionCardText(status) {
  if (!status?.guidance || status.guidance.mode === 'general') return null;
  return [
    'DegenDNA · 行动卡', status.steps[0].title,
    ...status.steps.map(s => s.when + '　' + s.text),
    status.guidance.fallback && '如果一时做不到　' + status.guidance.fallback,
    status.guidance.mode === 'trading'
      ? '用执行过程复盘。没遇到就留空，不需要为练习下单。这张卡不提供投资建议。'
      : '按自己的处境调整。需要帮助时可以随时联系专业人员。'
  ].filter(Boolean).join('\n\n');
}
