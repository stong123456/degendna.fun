import { isCurrentRecord } from './scoring.js';
import { withGuidance } from './report-guidance.js';
import { plainFacet } from './plain-reflections.js';

// A transparent reading of reported experiences and functioning, not a clinical scale.
export const stateRuleVersion = 'current-state-2.4-v2';
const checkpoints = {
  signals: '遇到下一条热门消息时，能否指出原始出处，并说出哪一部分还没有得到证实？',
  capital: '下次安排资金时，能不能说清哪些已经被占用，近期必要开支有没有着落？有困难时先寻求实际帮助。',
  holding: '回顾一次持有或退出决定，能否说出当时已知的一条依据，并将之后的涨跌单独放在一边？',
  winning: '回想盈利后的第一次决定，平时会做的检查里，哪些保留了，哪些略过了？',
  fomo: '再遇到一条收益消息时，能否先说出自己的原计划、哪些信息还不知道，再决定要不要继续看？',
  loss: '下一次想到亏损时，能否把当时的事实和后来的评价分开，给生活中必要的事留出时间？',
  marketbound: '回想一次原定的休息或进餐，是否被行情打断？哪些提醒确实需要保留？',
  execution: '下次改动计划时，能否指出新增的事实或现实条件？评价过程时先把最终盈亏放在一边。',
  quick: '必要的生活任务是否更容易完成，疲惫或烦躁有没有少占用一点时间？',
  mood: '一件必要的日常小事是否更容易开始，难受时有没有可联系的人？',
  anxiety: '担心出现后，是否更容易回到眼前的事情，而不是要求自己完全不担心？',
  stress: '非必要安排是否减少，是否多了一点休息或获得协助的空间？',
  sleep: '休息安排和白天清醒情况如何？反复睡不好或困倦影响生活时，带着记录就医。',
  trading: '交易是否仍挤占进餐、休息或必要生活资金？看生活影响，不用盈亏评价这次调整。',
  recovery: '哪项现实阻碍得到了一点协助，休息是否更容易安排？',
  support: '有没有增加一次让你安心的联系，或得到一项具体帮助？',
  workbound: '休息被工作打断的情况怎样，进餐和必要生活安排有没有更容易落实？',
  digital: '一次浏览结束后，是否更容易回到原本想做的事？',
  decisions: '有没有完成一个具体的小动作？看能否开始，不要求一次完成整件事。',
  boundaries: '在安全的关系里，是否有一次更清楚地确认或表达自己的需要？',
  selfview: '遇到不理想的结果时，是否能说清具体困难，而不把整个人都否定？',
  adjustment: '哪件安顿小事更容易处理，是否多了一个熟悉的安排或实际帮助？'
};
const byFrequency = (a, b) => b.frequent / b.answered - a.frequent / a.answered || b.occasional / b.answered - a.occasional / a.answered;
const contextReason = e => `${e.question}：你选择了“${e.label}”。`;

export function currentState(result) {
  if (!isCurrentRecord(result)) return null;
  const ctx = Object.fromEntries(result.context.filter(e => e.provided).map(e => [e.id, e.value]));
  const impact = result.context.filter(e => ['work', 'care', 'relations'].includes(e.id) && e.provided);
  const burden = result.domains.filter(d => d.kind === 'burden');
  const understood = burden.filter(d => d.interpretable);
  const frequent = understood.filter(d => d.frequent > 0).sort(byFrequency);
  const occasional = understood.filter(d => d.occasional > 0).sort(byFrequency);
  const resources = result.domains.filter(d => d.kind === 'resource' && d.interpretable && d.frequent > 0).sort(byFrequency);
  const complete = result.answered / result.totalItems >= .75 && burden.length > 0 && understood.length === burden.length;
  const focus = frequent[0] || occasional[0];
  const urgent = impact.some(e => e.value === 'substantial') || ctx.intensity === 'overwhelming';
  const affected = impact.some(e => e.value === 'clear');
  const someImpact = impact.some(e => e.value === 'some');
  const persistent = ['weeks', 'months', 'long'].includes(ctx.duration);
  const notice = result.notices[0];
  const plainFocus = focus ? plainFacet(result.id,focus) : null;
  let kind, title, description, basis = [];
  if (urgent) {
    kind = 'support-now';
    title = impact.some(e => e.value === 'substantial') ? '日常已经很难维持，现在需要有人一起帮你' : '你现在很难独自承受，需要尽快获得支持';
    description = '接下来最重要的是减轻眼前的负担，并尽快联系心理健康专业人员或医生。不要把恢复全部变成自己必须完成的任务，也不用等题目答完或再过几天。';
    basis = result.context.filter(e => e.provided && (e.value === 'substantial' || e.id === 'intensity' && e.value === 'overwhelming'));
  } else if (affected) {
    kind = 'daily-impact'; title = '困扰已明显影响日常，需要减负并安排支持';
    description = '你的回答说明，生活中的一些重要事情已经做得更困难。可以先减少一项非必要安排，同时联系专业人员讨论这些变化；自我照顾可以一起做。';
    basis = impact.filter(e => e.value === 'clear');
  } else if (ctx.change === 'worse') {
    kind = 'worsening'; title = '你感觉困扰正在加重，需要调整应对并寻求支持';
    description = '现有的安排可能还不足以应对这段时间的困难。请把最近的变化告诉可信任的人，并安排专业支持，不必靠反复做题确认自己是否够难受。';
    basis = result.context.filter(e => e.id === 'change' && e.provided);
  } else if (notice) {
    kind = 'specific-concern'; title = notice.title;
    description = notice.text;
  } else if (ctx.intensity === 'distressing') {
    kind = 'struggling'; title = '你正在费力应付，先把负担减下来';
    description = '即使某些体验出现得不多，你已经明确说自己应付起来费力。先处理最消耗你的那件事，也可以现在就安排一次专业支持对话。';
    basis = result.context.filter(e => e.id === 'intensity' && e.provided);
  } else if (persistent) {
    kind = 'persistent'; title = '困扰已持续一段时间，值得安排一次支持对话';
    description = '这轮困扰已经持续至少两周。仅凭持续时间不能判断原因或严重程度，但不必继续独自等待；可以联系专业人员，梳理生活影响和已经试过的办法。';
    basis = result.context.filter(e => e.id === 'duration' && e.provided);
  } else if (someImpact) {
    kind = 'some-impact'; title = '日常已经受到一些影响，先调整最费力的一件事';
    description = '你提到这些体验已经影响生活。先选一个能减轻实际负担的动作，再看它有没有帮助；暂时还能完成任务，也不等于必须继续硬撑。';
    basis = impact.filter(e => e.value === 'some');
  } else if (!complete) {
    kind = 'incomplete'; title = '目前信息不足，还不能明确概括你的状态';
    description = focus ? `已答内容里，“${focus.label}”值得先留意。其他方面还没了解充分，下面的动作只针对你已经分享的部分。` : '你还没有提供足够的困扰频率回答。可以补充最关心的题目，或直接说明生活受到什么影响；不想回答的内容仍可留白。';
    if (ctx.intensity === 'manageable') description += '你也提到有些难受、尚能承受，这部分感受仍值得照顾。';
  } else if (focus) {
    kind = focus.frequent ? 'recurring' : 'occasional';
    const example = focus.evidence.reduce((a, b) => b.value > a.value ? b : a);
    title = `值得留意的方面 · ${focus.label}`;
    description = `你对“${example.text.replace(/。$/, '')}”选择了“${example.response}”。` +
      (impact.length < 3 ? '这次没有完整填写生活影响，单凭频率无法判断影响有多大。' :
        '你没有报告这些体验影响工作、照顾自己或人际关系，仍可关注当时的感受。');
  } else if (ctx.intensity === 'manageable') {
    kind = 'occasional';
    title = '你提到有些难受，目前还能承受';
    description = '即使困扰不常发生，也可以回想最近一次对生活的影响。';
    basis = result.context.filter(e => e.id === 'intensity');
  } else {
    kind = 'infrequent'; title = '本次回答中的困扰出现较少，先保留有帮助的安排';
    description = '回答充分的困扰题都选择了“从不”或“很少”。这次可以先维持对你有帮助的安排；这不代表未问到的方面没有困难，也不是健康证明。';
  }

  const reasons = basis.map(contextReason);
  if (focus) reasons.push(`“${focus.label}”已答 ${focus.answered}/${focus.total} 题：${focus.frequent} 题选择经常或几乎总是，${focus.occasional} 题选择有时。`);
  if (!reasons.length && !notice) reasons.push(complete ? '本模块的各个困扰方面均达到回答覆盖要求，没有条目选择经常或几乎总是。' : `已提供 ${result.answered}/${result.totalItems} 题的发生频率；未答和跳过不按“从不”处理。`);
  const evidence = notice ? notice.evidence : focus ? focus.evidence.filter(e => e.value >= (focus.frequent ? 3 : 2)).slice(0, 3) : [];
  const knowsImpact = impact.length === 3;
  const caveats = [];
  if (!complete) caveats.push('部分频率回答还不充分。建议仅依据已答项目或你主动提供的生活影响，不能概括整体情况。');
  if (!knowsImpact && !(focus && ['recurring', 'occasional'].includes(kind))) caveats.push('生活影响信息还不完整，因此不判断你是否仍能正常应付，也不推断严重程度。');
  if (ctx.intensity === 'none' && frequent.length) caveats.push('你也选择了“没有相应困扰”。这与较常出现的体验可能指向不同处境，请结合原题确认；这里不会替你修改答案。');

  const professional = urgent || affected || persistent || ctx.change === 'worse' || ctx.intensity === 'distressing';
  const priority = urgent ? '先获得现实支持，帮助维持眼前的基本生活' : professional ? '先减轻眼前的负担，并安排一次支持对话' : notice ? notice.title : focus ? `先照顾：${plainFocus?.title || focus.label}` : kind === 'incomplete' ? '先说清最影响你的一件事' : resources.length ? '先保留一项已经有帮助的安排' : '先照顾一项必要的生活安排';
  const action = plainFocus?.step || (resources[0] ? plainFacet(result.id,resources[0])?.step : null) || '选一件今天必要的生活小事，看看需要什么时间、精力或实际帮助；不必为了完成建议增加新负担。';
  const steps = urgent ? [
    { when: '现在', title: '联系一个可信任的人，并尽快安排专业帮助', text: '可以直接说：“我最近很难应付，能陪我一起联系医生或心理健康专业人员吗？”若此刻可能伤害自己或无法保证安全，立即联系当地紧急服务或去急诊。' },
    { when: '今天', title: '把一项必要安排交给别人一起处理', text: '从进餐、出行、必要职责里选一项最难维持的事，提出具体协助请求；暂缓可以延后的额外任务。' },
    { when: '获得支持后', title: '按实际情况决定下一步', text: '向帮助你的人说明何时开始、哪些事变难，以及已经试过什么。与专业人员商量后续安排，不用等复测结果再求助。' }
  ] : [
    { when: '今天', title: notice ? '把当时的情况告诉可以协助的人' : focus ? '先做一个与你的回答对应的小动作' : kind === 'incomplete' ? '先描述一次真实发生的情况' : '保留一件对自己有帮助的小事', text: notice ? '说明事情发生在什么时候、哪些安排受到了影响，以及目前最需要哪一种实际协助。' : kind === 'incomplete' && !focus ? '用自己的纸笔写三句话：发生了什么、当时什么感受、最影响哪件事。也可以返回补充生活影响信息，再生成结果。' : action },
    { when: professional ? '尽快安排' : '接下来几天', title: professional ? '把这段时间的困难带到一次支持对话里' : resources.length ? `继续用上：${resources[0].label}` : '为这一步准备现实条件', text: professional ? '联系心理健康专业人员或医生，说明困扰持续多久、是否加重、哪些事情受到影响。需要时请可信任的人协助联系；不必先把自我照顾练习做完。' : resources[0]?.action || '如果行动被时间、工作量或照护责任挡住，先找一项可以商量的安排，或提出一个具体协助请求。做不到不等于不够努力。' },
    { when: '一周内回看', title: '用生活中的变化判断是否有帮助', text: checkpoints[result.id] || '眼前最费力的事情是否容易了一点，是否得到需要的支持？不以类型代号或答题分数衡量进步。' }
  ];
  if (professional && !urgent) {
    // Functioning, persistence or intensity should take precedence over generic exercises.
    steps.unshift({ ...steps.splice(1, 1)[0], when: '优先安排' });
  }
  return withGuidance(result, { ruleVersion: stateRuleVersion, kind, title, description, reasons, evidence, caveats, priority, steps,
    checkpoint: '看实际生活有没有变容易：困扰占用的时间、必要任务能否完成、是否更容易休息或获得帮助。没有变化时，可以缩小动作或调整安排，不把它归为你的失败。',
    escalation: '如果困扰加重、持续影响生活，或这些尝试没有帮助，请联系心理健康专业人员或医生；不必等满一周。若此刻可能伤害自己或无法保证安全，请立即使用安全支持入口、联系当地紧急服务或去急诊。',
    boundary: '这是基于本次回答的近期状态与行动建议，不是疾病诊断，也不预测恢复时间。' }, {focus, professional, complete});
}
