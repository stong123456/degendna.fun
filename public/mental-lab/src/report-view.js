import { compareRecords, minimumAnswers, sources } from './scoring.js';
import { humanizeReport } from './report-copy.js';
import { currentState } from './current-state.js';
import { resultInsights } from './result-insights.js';
import { recentType } from './recent-type.js';

const bands = ['从不 / 很少', '有时', '经常 / 几乎总是', '未提供频率'];

function evidenceList(el, evidence) {
  if (!evidence?.length) return null;
  return el('ul', {class: 'answer-evidence'}, evidence.map(item =>
    el('li', {}, [el('span', {}, item.text), el('strong', {}, item.response)])
  ));
}

function domainRow(el, d) {
  const counts = [d.infrequent, d.occasional, d.frequent, d.total - d.answered];
  const distribution = counts.map((n, i) => `${bands[i]} ${n} 题`).join('，');
  return el('details', {
    class: `domain-report facet-card ${d.kind}`, 'data-facet': d.key, tabindex: '-1', id: 'facet-' + d.key
  }, [
    el('summary', {}, [
      el('span', {class: 'facet-name'}, [el('b', {}, d.label),
        el('small', {}, `${d.answered}/${d.total} 有效${d.interpretable ? '' : ' · 暂不概括'}`)]),
      el('span', {class: 'band-chart', role: 'img', 'aria-label': distribution},
        counts.map((n, i) => n ? el('span', {class: 'band-' + i, style: 'flex:' + n}, String(n)) : null)),
      el('span', {class: 'disclosure-mark', 'aria-hidden': 'true'}, '+')
    ]),
    el('div', {class: 'facet-body'}, [
      el('small', {}, distribution),
      evidenceList(el, d.evidence),
      !d.interpretable
        ? el('p', {}, `本组需要至少 ${minimumAnswers(d.total)} 题有效回答，还差 ${minimumAnswers(d.total) - d.answered} 题。可以保留空白。`)
        : el('p', {class: 'domain-interpretation'}, [
            el('b', {}, d.hypothesis ? '一种可能的理解　' : '回答解读　'), d.interpretation
          ]),
      d.interpretable && (d.frequent || d.occasional) ? el('p', {}, [el('b', {}, '可以尝试　'), d.nextStep || d.action]) : null,
      d.interpretable && (d.frequent || d.occasional) ? el('details', {class:'reflection-prompt'}, [
        el('summary', {}, '结合当时的处境再想一想'),
        el('p', {}, d.care), d.hypothesis ? el('p', {}, d.hypothesis) : null
      ]) : null,
      el('small', {}, d.limit)
    ])
  ]);
}

function perspective(el, type) {
  if (!type) return null;
  return el('section', {class: 'recent-type', 'data-type-state': type.state}, [
    el('small', {}, '近期类型 · 仅作回顾，代号不代表等级'),
    el('h3', {}, [type.name || '暂不概括为一种类型', type.code ? el('strong', {class: 'type-code'}, type.code) : null]),
    el('p', {}, type.text),
    el('details', {}, [el('summary', {}, '查看类型依据与匹配规则'),
      evidenceList(el, type.evidence),
      type.secondary ? el('h3', {}, `${type.secondary.name} · ${type.secondary.code}`) : null,
      type.secondary ? el('p', {}, type.secondary.text) : null,
      evidenceList(el, type.secondary?.evidence),
      el('p', {}, '至少四分之三的题目有有效回答，相关组也需达到覆盖要求。组内至少两题且不少于一半的有效回答选择“经常”或“几乎总是”，才考虑匹配。生活场景中两组比例相差不足 15 个百分点时可并列，三组及以上接近时不强选主类型。这是试行的整理方法。')
    ])
  ]);
}

function review(el, result, { previous, recordDate }) {
  const comparison = previous ? compareRecords(result, previous) : [];
  return el('section', {id: 'report-review', class: 'report-section', tabindex: '-1'}, [
    el('h2', {}, '与上次对照'),
    comparison.length ? el('div', {}, [
      el('small', {}, `${recordDate(previous.createdAt)} → ${recordDate(result.createdAt)}`),
      el('ul', {}, comparison.map(row => el('li', {},
        `${row.kind === 'resource' ? '支持' : '困扰'} · ${row.label}　较常出现 ${row.previous}/${row.total} → ${row.current}/${row.total} 题`))),
      el('p', {}, '仅比较同模块、同版本、同观察期和有效题目相同的组。观察期可能重叠，数量变化不能说明好转或恶化。')
    ]) : el('p', {}, '本机暂无可比的更早记录。下次用同一套题回顾时，只对照版本、观察期和有效题目一致的组。')
  ]);
}

export function reportView(el, raw, options) {
  const result = humanizeReport(raw);
  const status = currentState(result);
  const profile = resultInsights(result);
  const exercise = profile.exercise;
  const { saved, error, edit, recordDate, setRoute, focusSection } = options;
  const support = ['support-now', 'daily-impact', 'worsening', 'struggling', 'persistent'].includes(status.kind);
  const jump = (id, label) => el('a', {href: '#' + id, onclick: e => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (target.tagName === 'DETAILS') target.open = true;
    focusSection(target);
  }}, label);
  const action = (label, onclick) => el('button', {class: 'secondary', onclick}, label);
  const section = (id, title, children) => el('section', {class: 'report-section', id, tabindex: '-1'}, [
    el('h2', {}, title), ...children
  ]);
  const notices = result.notices;
  const showFirstStep = ['recurring', 'occasional'].includes(status.kind) && profile.costs.length > 0;
  const remaining = result.totalItems - result.answered - result.skipped;
  const highlight = (d, label) => d ? jump('facet-' + d.key,
    `${label} · ${d.label}　${d.frequent || d.occasional} 项${d.frequent ? '较常出现' : '有时出现'} ↗`) : null;
  const evidence = section('report-evidence', '按题组看回答', [
    el('p', {}, '每段数字代表题数。展开可核对原题、所选频率和建议。困扰和支持分别呈现。'),
    el('div', {class: 'band-key'}, bands.map((name, i) =>
      el('span', {}, [el('i', {class: 'band-' + i}), name]))),
    ...['burden', 'resource'].map(kind => el('section', {class: 'facet-set ' + kind}, [
      el('h3', {}, kind === 'burden' ? '困扰与压力' : '资源与支持'),
      ...result.domains.filter(d => d.kind === kind).map(d => domainRow(el, d))
    ])),
    el('details', {class: 'report-fold'}, [
      el('summary', {}, `生活影响与背景 · 已提供 ${result.context.filter(c => c.provided).length}/${result.context.length} 项`),
      el('dl', {class: 'context-results'}, result.context.flatMap(c => [
        el('dt', {}, c.question), el('dd', {}, c.label)
      ])),
      ...result.patterns.map(p => el('article', {}, [
        el('h3', {}, p.title), el('p', {}, p.text), el('small', {}, p.evidence.join(' · ') + '。同时出现不能说明因果。')
      ]))
    ]),
    perspective(el, recentType(result))
  ]);
  const actions = section('report-actions', '接下来可以做什么', [
    ...status.steps.slice(showFirstStep ? 1 : 0).map(step => el('article', {class: 'state-step'}, [
      el('small', {}, step.when), el('h3', {}, step.title),
      el('p', {}, step.text)
    ])),
    el('details', {class: 'report-fold'}, [
      el('summary', {}, exercise.matched ? '情境练习 · ' + (profile.costs[0] || profile.strengths[0]).label : '可选的一般练习 · 与个人回答无关'),
      el('p', {}, exercise.exercise), el('p', {}, exercise.example),
      el('p', {}, [el('b', {}, '容易忽略　'), exercise.trap]),
      el('p', {}, exercise.checkpoint), el('p', {}, exercise.question)
    ]),
    el('details', {class: 'report-fold'}, [
      el('summary', {}, result.support.title), el('p', {}, result.support.text),
      el('p', {}, status.checkpoint), el('p', {}, status.escalation),
      el('small', {}, result.support.reasons.join(' '))
    ]),
    el('p', {}, '下列工具独立打开，不会带入你的回答。'),
    el('div', {class: 'care-options'}, options.tools.map(t => action(t.title, () => options.openTool(t.id))))
  ]);
  return el('section', {id: 'result', tabindex: '-1', class: 'reflection-report', 'aria-label': '个人自查报告'}, [
    el('header', {class: 'current-state', 'data-state': status.kind}, [
      el('div', {class: 'report-meta'}, [
        el('strong', {}, `${result.title} · ${result.scope}`), el('small', {}, recordDate(result.createdAt))
      ]),
      el('h2', {}, status.title),
      el('p', {class: 'state-description'}, status.description),
      ...notices.map(n => el('aside', {class: 'report-alert'}, [
        n.title === status.title ? null : el('h3', {}, n.title),
        n.text === status.description ? null : el('p', {}, n.text),
        evidenceList(el, n.evidence)
      ])),
      showFirstStep ? el('article', {class: 'state-step first-action'}, [
        el('small', {}, '今天可以试试'), el('p', {}, status.steps[0].text),
        options.backToTrading && !notices.length && !support
          ? el('button', {class:'practice-toggle', onclick:options.backToTrading}, '去交易改善选一个练习') : null
      ]) : null,
      support || notices.length ? action('查看即时安全支持', () => setRoute('safety')) : null,
      el('div', {class: 'answer-stats'}, [
        ['有效回答', `${result.answered}/${result.totalItems}`], ['主动跳过', result.skipped], ['尚未作答', remaining]
      ].map(([label, n]) => el('span', {}, [el('small', {}, label), el('strong', {}, n)]))),
      el('div', {class: 'reading-links', id: 'report-insights', tabindex: '-1'}, [
        highlight(profile.costs[0], '留意'), highlight(profile.strengths[0], '保留')
      ]),
      !result.answered ? el('p', {}, result.summary) : null,
      ...result.warnings.map(text => el('small', {}, text)),
      el('details', {}, [
        el('summary', {}, '为什么得到这个结果？'),
        ...status.reasons.map(reason => el('p', {}, reason)),
        notices.length ? null : evidenceList(el, status.evidence),
        ...status.caveats.map(c => el('p', {}, c)), el('small', {}, status.boundary)
      ]),
      el('div', {class: 'report-meta'}, [
        el('small', {}, `成人原创自查 · 非诊断 · ${saved ? '已保存到本机' : '此报告未保存'}`),
        edit ? el('button', {class: 'text-action', onclick: edit}, remaining ? '返回补答' : '核对或修改回答') : null
      ])
    ]),
    error ? el('p', {role: 'alert'}, error) : null,
    el('nav', {class: 'report-jumps', 'aria-label': '报告内容导航'}, [
      jump('report-actions', '行动建议'), jump('report-evidence', '回答依据'),
      jump('report-review', '前后对照'), jump('report-files', '保存与导出')
    ]),
    ...(support || notices.length ? [actions, evidence] : [evidence, actions]),
    review(el, result, options),
    el('details', {class: 'report-fold report-method'}, [
      el('summary', {}, '解读规则、版本与参考资料'),
      el('p', {}, '每组至少回答 3 题且覆盖 75% 才概括。优先展示较常出现的困扰。至少两项且不少于一半有效回答为“经常”或“几乎总是”时才突出一项资源。生活影响和单独安全提示可独立于频率触发。'),
      el('p', {}, profile.boundary),
      el('ul', {}, result.limitations.map(text => el('li', {}, text))),
      el('small', {}, `题库 ${result.version} · 当前解读 ${profile.version} · ${status.ruleVersion}`),
      el('p', {}, '参考资料用于审阅内容和求助边界，相关机构未验证本产品。'),
      el('ul', {}, sources.map(s => el('li', {}, el('a', {href: s.url, target: '_blank', rel: 'noopener noreferrer'}, s.title))))
    ]),
    section('report-files', saved ? '已保存到本机' : '保存与导出', [
      el('p', {}, '报告含个人回答。本机记录和导出的文字文件都未加密，请谨慎保管。'),
      error ? el('p', {role: 'alert'}, error) : null,
      el('div', {class: 'care-options'}, [
        saved ? action('已保存，查看本地记录', () => setRoute('records')) : action('将这份报告保存到本机', options.save),
        action('导出私密文字报告', options.download), options.backToTrading ? action('返回交易改善', options.backToTrading) : action('返回心理自测', () => setRoute('library')),
        action('我现在需要即时支持', () => setRoute('safety'))
      ])
    ])
  ]);
}
