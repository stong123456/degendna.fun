import { validateBackup, REPORT_KEY } from '../../../public/mental-lab/src/privacy.js';
import { useState } from 'react';
import { chronologicalRecords, isCurrentRecord } from '../../../public/mental-lab/src/scoring.js';
import { recentType } from '../../../public/mental-lab/src/recent-type.js';
import { humanizeReport } from '../../../public/mental-lab/src/report-copy.js';
import { mentalLink } from './mental-theme.js';
import { guidanceText } from '../../../public/mental-lab/src/report-guidance.js';
import { currentState } from '../../../public/mental-lab/src/current-state.js';
import { resultInsights } from '../../../public/mental-lab/src/result-insights.js';

export default function RecentReportWorkspace({ theme }) {
  const [report, setReport] = useState(null);
  const [message, setMessage] = useState('主动点击后，只读取当前浏览器里最近的一份新版自查，不会发送给模型。');
  function load() {
    try {
      const rows = JSON.parse(localStorage.getItem(REPORT_KEY) ?? '[]');
      if (!Array.isArray(rows) || rows.length > 100) throw Error('无法读取本地记录');
      const latest = chronologicalRecords(rows).find(isCurrentRecord);
      const rebuilt = latest && validateBackup({
        format: 'degendna-private-backup', version: 1, values: { [REPORT_KEY]: [latest] }
      })[REPORT_KEY][0];
      setReport(rebuilt ? humanizeReport(rebuilt) : null);
      setMessage(latest ? '已读取本机记录，没有发给模型。' : '这里还没有保存过新版自查。你可以先去自测库，愿意时再选择本地保存。');
    } catch { setReport(null); setMessage('暂时无法读取本机记录，你仍可以直接去做自查。'); }
  }
  const type = report ? recentType(report) : null;
  const status = report ? currentState(report) : null;
  const [lead, ...notes] = status ? guidanceText(status) : [];
  const insights = report ? resultInsights(report) : null;
  return <main className="tool-workspace persona-workspace">
    <h1>聊聊我的近期自查</h1><p>看看自己最近在经历什么，也看看哪些小事曾经帮到你。</p>
    <div className="intro-actions"><button className="primary-outline" onClick={load}>读取我保存的新版自查</button><a href={mentalLink('library', theme)}>前往自测库</a></div>
    <p role="status">{message}</p>
    {report && <section className="persona-result"><h2>{report.title}</h2>
      <p>{report.scope} · {new Date(report.createdAt).toLocaleDateString('zh-CN')} · 有效回答 {report.answered}/{report.totalItems} · 主动跳过 {report.skipped} · 尚未作答 {report.totalItems - report.answered - report.skipped}</p>
      {status && <article className="current-state" data-state={status.kind}>
        <h3>{status.title}</h3>
        {(!status.guidance?.answer || status.guidance.mode === 'maintain') && <p>{status.description}</p>}
        {lead && <p>{lead}</p>}
        {report.notices.map(n => <section key={n.type}>
          {n.title !== status.title && <><h3>{n.title}</h3><p>{n.text}</p></>}
          <ul>{n.evidence.map(e => <li key={e.id}>{e.text}　{e.response}</li>)}</ul>
        </section>)}
        <a href={mentalLink('safety', theme)}>查看即时安全支持</a>
        <details><summary>为什么得到这个结果？</summary>
          <ul>{status.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
          {status.caveats.map(text => <p key={text}>{text}</p>)}
        </details>
        {report.warnings.map(text => <p key={text}>{text}</p>)}
        <h3>接下来可以做什么</h3>
        {status.steps.map(step => <section className="state-step" key={step.when}>
          <small>{step.when}</small><h4>{step.title}</h4><p>{step.text}</p>
        </section>)}
        {notes.map((line,i) => <p key={i} style={{whiteSpace:'pre-line'}}>{line}</p>)}
        <details><summary>回看调整与求助时机</summary><p>{status.checkpoint}</p><p>{status.escalation}</p></details>
        <p>{status.boundary}</p>
      </article>}
      {insights && <article className="report-insights"><h3>听懂自己的心事，也找到下一步</h3><p>{insights.boundary}</p>
        {['burden', 'resource'].map(kind => <section key={kind}>
          <h4>{kind === 'burden' ? '困扰与压力' : '资源与支持'}</h4>
          {report.domains.filter(d => d.kind === kind).map(d => <details key={d.key}>
            <summary>{d.label} · 有效 {d.answered}/{d.total} · {d.interpretable ? '较常出现 ' + d.frequent + ' 项' : '暂不概括'}</summary>
            <ul>{d.evidence.map(e => <li key={e.id}>{e.text}　{e.response}</li>)}</ul>
            <p>{d.interpretation}</p>
            {d.interpretable && d.frequent + d.occasional > 0 && <>
              <p className="insight-care">{d.care}</p><p>{d.nextStep}</p>
            </>}
            <small>{d.limit}</small>
          </details>)}
        </section>)}
        {insights.bridge && <p>{insights.bridge}</p>}
        {insights.unknown.length>0 && <p>暂不能概括：{insights.unknown.join('、')}</p>}
        <h4>{insights.exercise.matched?'本专题的延伸练习':'可选的一般场景练习，尚无足够个体依据'}</h4><p>{insights.exercise.exercise}</p><p>{insights.exercise.example}</p><h4>容易忽略的地方</h4><p>{insights.exercise.trap}</p><h4>如何回看</h4><p>{insights.exercise.checkpoint}</p><p>{insights.exercise.question}</p><small>展示解读版本：{insights.version}</small>
      </article>}
      {type && <article><h3>{type.name || '先不急着选一个类型'} {type.code || ''}</h3><p>{type.text}</p></article>}<p>如果想聊其中一件事，可以去“小镜聊聊”自己输入愿意分享的部分。</p></section>}
  </main>;
}
