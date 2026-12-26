import { guidanceText } from './report-guidance.js';
import { humanizeReport } from './report-copy.js';
import { currentState } from './current-state.js';
import { recentType } from './recent-type.js';
import { resultInsights } from './result-insights.js';
import { isCurrentRecord } from './scoring.js';

function domainText(d) {
  const title = `${d.kind === 'resource' ? '资源' : '困扰'} · ${d.label}（有效 ${d.answered}/${d.total}）`;
  const evidence = d.evidence.map(e => `${e.text}　${e.response}`);
  return [
    title,
    `从不或很少 ${d.infrequent} 项，有时 ${d.occasional} 项，经常或几乎总是 ${d.frequent} 项，未提供频率 ${d.total - d.answered} 项`,
    ...evidence, d.interpretation,
    ...(d.interpretable && (d.frequent || d.occasional) ? [d.care, d.nextStep, d.hypothesis] : []),
    d.limit
  ].filter(Boolean).join('\n');
}

export function privateReportText(raw) {
  if (!isCurrentRecord(raw)) throw new Error('请使用当前版本的有效报告。');
  const result = humanizeReport(raw);
  const status = currentState(result);
  const type = recentType(result);
  const [answer, ...details] = guidanceText(status);
  const {version, exercise} = resultInsights(result);
  return [
    'DegenDNA 私密自查报告', result.title,
    `${result.scope} · ${result.createdAt}`,
    `题库 ${result.version} · 当前解读 ${version} · ${status.ruleVersion}`,
    `有效回答 ${result.answered}/${result.totalItems} · 主动跳过 ${result.skipped} · 尚未作答 ${result.totalItems - result.answered - result.skipped}`,
    '仅依据本次自报回答，原创工具，尚未经临床验证，不是诊断。请保管文件，不建议公开分享。',
    status.title, status.guidance?.mode === 'trading' || status.guidance?.mode === 'mental' ? null : status.description,
    ...result.notices.filter(n => n.title !== status.title).flatMap(n => [n.title, n.text]),
    answer,
    '行动建议', ...status.steps.map(s => `${s.when} · ${s.title}\n${s.text}`),
    ...details, ...status.reasons, ...status.caveats, ...result.warnings,
    status.checkpoint, status.escalation,
    '分组回答与解读', ...result.domains.map(domainText),
    '生活影响与背景', ...result.context.map(e => `${e.question}　${e.label}`),
    ...result.patterns.map(p => `${p.title}　${p.text}`),
    ...(type ? [type.name || '暂不选主类型', type.text] : []),
    exercise.matched ? '情境练习' : '可选的一般练习，尚无足够个体依据',
    exercise.exercise, exercise.example, exercise.trap, exercise.checkpoint, exercise.question,
    result.support.title, result.support.text, ...result.limitations
  ].filter(Boolean).join('\n\n');
}
