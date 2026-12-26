import { helix, toolArt } from './visuals.js';
import { pretradeView } from './pretrade.js';
import { iconNodes } from './icons.js';
import { habitView, habitLinks, openHabitEditor } from './habit-view.js';
import { recallGuide } from "./question-guide.js";
import { reportView } from "./report-view.js";
import { localStore } from "./storage.js";
import { assessments, assessmentMap, responseScale, contextQuestions } from "./assessments.js";
import { buildCompositeProfile, scoreAssessment, isCurrentRecord, chronologicalRecords, previousComparableRecord, sources } from "./scoring.js";
import { privateReportText } from "./report-text.js";
import { careTools } from "./care-tools.js";
import { currentState } from "./current-state.js";
import { tradingTopics, topicJourneys } from './trading-topics.js';
import { isTrading, practice, tradingView } from './trading-practice.js';
import { resetView, resetTools, clearResetMemory } from './reset.js';
import { playView, clearPlayMemory } from './play.js';
import { privacyView, writeDraft, readDraft, DRAFT_KEY, downloadFile, rebuildReport, REPORT_KEY } from './privacy.js';
import { clearCareMemory } from './care-tools.js';
import { productBuild } from "./build-mode.js";
import { versionView } from "./version.js";
import { accountView } from "./account.js";
const routes = ['me','pretrade','habits','account','version','home','about','library','trading','care','scenes','play','reset','privacy','records','safety','method'];

const storageKey = REPORT_KEY;
const themeKey = "degendna-mental-lab-theme";
const app = document.querySelector("#app");

const themes = [
  { id: 'garden', name: '暖光疗愈', icon: 'sun' },
  { id: 'prism', name: '晶体实验室', icon: 'gem' },
  { id: 'night', name: '夜航诊所', icon: 'moon' }
];

function readPreference(key) {
  try { return localStore.getItem(key); } catch { return null; }
}
const initialTheme = new URLSearchParams(location.search).get("theme") || readPreference(themeKey);

const state = {
  route: routes.includes(new URLSearchParams(location.search).get('page')) ? new URLSearchParams(location.search).get('page') : "home",
  activeAssessmentId: "fomo",
  practiceId: "fomo",
  groupMode: false,
  habitTab: 'today',
  resetTool: new URLSearchParams(location.search).get("tool") || "pause",
  answers: {},
  context: {},
  lastResult: null,
  savedThisRun: false,
  storageError: "",
  recordsError: "",
  recordsFilter: "all",
  saveLocal: false,
  theme: themes.some((theme) => theme.id === initialTheme) ? initialTheme : "garden"
};

const navItems = [
  ['home', '首页', 'house'],
  ['trading', '交易改善', 'chart-no-axes-combined'],
  ['library', '心理自测', 'brain'],
  ['xiaojing', '小镜 AI', 'messages-square'],
  ['me', '我的', 'circle-user-round']
];

function icon(name) {
  function svgNode(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
  }
  const svg = svgNode('svg', {
    'data-lucide':name, class:'icon lucide lucide-' + name, 'aria-hidden':'true',
    width:24, height:24, viewBox:'0 0 24 24', fill:'none', stroke:'currentColor',
    'stroke-width':2, 'stroke-linecap':'round', 'stroke-linejoin':'round'
  });
  for (const [tag,attrs] of iconNodes[name]) svg.append(svgNode(tag,attrs));
  return svg;
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === "class") node.className = value;
    else if (key === "html") node.innerHTML = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key.startsWith("aria-") && typeof value === "boolean") node.setAttribute(key, String(value));
    else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function getRawRecords() {
  state.recordsError = "";
  try {
    const rows=JSON.parse(localStore.getItem(storageKey) ?? '[]');
    if (!Array.isArray(rows) || rows.length > 100 || rows.some(row => !row || typeof row.title !== 'string')) throw Error('Invalid records');
    return chronologicalRecords(rows);
  } catch {
    state.recordsError = "暂时无法读取本地记录，可能是浏览器限制或数据损坏。这不表示记录为空；请先检查浏览器权限或保留原始备份，不要急着清除数据。";
    return [];
  }
}

// A synchronous render can ask for the same row in the list, report and rail.
// Rebuild once from original evidence, and release references after rendering.
let renderRecords;
const recordSources = new WeakMap();
function getRecords({latest=false, id}={}) {
  const source = renderRecords ??= {rows:getRawRecords(), rebuilt:new Map()};
  const records = [];
  for (const row of source.rows) {
    if (id && row.id!==id) continue;
    if (latest && (!assessmentMap[row.id] ||
        (state.route==='library' && isTrading(assessmentMap[row.id])))) continue;
    if (!source.rebuilt.has(row)) {
      let result;
      try { result = rebuildReport(row); }
      catch {
        const damaged = !!assessmentMap[row.id] && row.version===assessmentMap[row.id].version;
        result = {id:row.id,title:row.title,createdAt:row.createdAt,legacy:true,damaged};
      }
      source.rebuilt.set(row,result);
      if (!latest && state.route==='records') recordSources.set(result,row);
    }
    const record = source.rebuilt.get(row);
    if (!latest) records.push(record);
    else if (!record.legacy) return record;
  }
  return latest ? null : records;
}

function saveRecord(result) {
  if (!isCurrentRecord(result)) return false;
  const records = getRawRecords();
  if(state.recordsError){state.storageError="未能读取已有记录，为避免覆盖，暂未保存。本次报告仍可查看和导出。";return false;}
  if (records.some(r => assessmentMap[r.id] && r.version===assessmentMap[r.id].version && !isCurrentRecord(r))) {
    state.storageError = "已有报告的回答依据不完整，已暂停写入。请先备份并在本地记录中核对。";
    return false;
  }
  records.unshift(result);
  try {
    localStore.setItem(storageKey, JSON.stringify(records.slice(0, 100)));
    return true;
  } catch {
    state.storageError = "浏览器未能保存记录。本次报告仍可查看，但关闭页面后可能丢失。";
    return false;
  }
}

function setRoute(route) {
  if (route === 'xiaojing' && productBuild.mode==='deweb') { state.route='external-ai';render();return; }
  if (route === 'xiaojing') { location.href = `/xiaojing/?theme=${state.theme}`; return; }
  if (state.route === 'assessment' && state.lastResult) {
    state.answers = {};
    state.context = {};
    state.saveLocal = false;
    state.savedThisRun = false;
  }
  state.route = route;
  const url = new URL(location.href);
  if (routes.includes(route) && route !== 'home') url.searchParams.set("page", route);
  else url.searchParams.delete("page");
  history.replaceState(null, "", url);
  state.lastResult = null;
  render();
  window.scrollTo(0, 0);
}

function selectAssessment(id, route = "home") {
  if (assessmentMap[id]?.safetyOnly) return setRoute('safety');
  if (Object.keys(state.answers).length && !state.lastResult && !confirm('开始另一套自查会清空当前内存中的回答。已主动保存的草稿仍会保留。继续吗？')) return;
  state.activeAssessmentId = id;
  state.groupMode = false;
  state.saveLocal = false;
  state.answers = {};
  state.context = {};
  state.lastResult = null;
  state.savedThisRun = false;
  state.storageError = "";
  state.route = route;
  render();
  window.scrollTo(0, 0);
}

function getActiveAssessment() {
  return assessmentMap[state.activeAssessmentId] || assessments[0];
}

function inTrading() {
  return state.route === 'pretrade' || state.route === 'habits' || state.route === 'trading' || state.route === 'assessment' && isTrading(getActiveAssessment());
}

function openHabits(tab = 'today') {
  if (tab === 'new') return openHabitEditor(el,null,()=>openHabits());
  state.habitTab = tab;
  setRoute('habits');
}

function openPractice(id) {
  if (practice[id]) state.practiceId = id;
  setRoute('trading');
}

function openTool(id) {
  state.resetTool = id;
  setRoute('reset');
}

function shell(content) {
  const side = state.route === 'assessment' ? assessmentRail()
    : ['library','scenes','records','care'].includes(state.route) && !state.lastResult ? statusRail() : null;
  return el('div', {class:'product-shell theme-' + state.theme, 'data-route':state.route}, [
    el('a', {class:'skip-main', href:'#main-content', onclick:e=>{
      e.preventDefault();
      focusSection(document.getElementById('main-content'));
    }}, '跳到正文'),
    topBar(),
    el('div', {class:'page-frame' + (side ? ' has-index' : '')}, [
      el('main', {class:'workspace', id:'main-content', tabindex:'-1'}, content),
      side
    ]),
    el('footer', {class:'workspace-footer'}, [
      el('span',{},'你不是账户余额，也不是一次交易结果。'),
      el('div',{},[['method','原创自测 · 非诊断'],['privacy','隐私与备份'],['version','核对版本']].map(
        ([route,label])=>el('button',{onclick:()=>setRoute(route)},label)))
    ])
  ]);
}

function navLabel(route,label) {
  const extra = text => el('span',{class:'nav-extra'},text);
  if (route === 'library') return [extra('心理'),'自测'];
  if (route === 'xiaojing') return ['小镜',extra(' AI')];
  return label;
}

function topBar() {
  const section = {home:'home',library:'library',scenes:'library',assessment:'library','external-ai':'xiaojing'};
  const active = inTrading() ? 'trading' : section[state.route] || 'me';
  const utility = (route, title, label, glyph) => el('button', {
    class:'bar-action', 'aria-label':title, title, onclick:()=>setRoute(route)
  },[icon(glyph),el('span',{},label)]);
  return el('header', {class:'icon-rail'}, [
    el('div',{class:'topbar'},[
      el('button',{class:'dna-logo','aria-label':'DegenDNA',onclick:()=>setRoute('home')},[
        el('img',{alt:'',src:new URL('../assets/apple-touch-icon.png',import.meta.url),width:36,height:36}), 'DegenDNA'
      ]),
      el('nav',{'aria-label':'主导航',class:'main-nav'},navItems.map(([route,label,symbol])=>
        el('button',{class:'rail-button','aria-label':label, 'aria-current':active===route?'page':null,
          onclick:()=>setRoute(route)},[icon(symbol),el('span',{class:'nav-label'},navLabel(route,label))]))),
      el('div',{class:'bar-actions'},[
        compactThemeSwitch(),
        utility('records','本地记录','记录','book-open'),
        utility('safety','安全支持','支持','heart-handshake')
      ])
    ])
  ]);
}

function personalView() {
  const sections = [
    ['我的空间', [
      ['habits','交易练习','继续练习，回看 7 天和 30 天记录','bookmark'],
      ['records','本地记录','查看已保存的自查，进行同项复测','book-open'],
      ['privacy','隐私与备份','导出、恢复或清除本机记录','lock-keyhole'],
      ['account','我的账号','管理登录信息，账号不关联本机自查','circle-user-round']
    ]],
    ['更多工具', [
      ['reset','复盘工具','暂停、复盘和睡前收尾','leaf'],
      ['care','日常照顾','记录心情，整理眼下的小事','sprout'],
      ['play','交易风格','用 8 个想象情境生成趣味风格卡','sparkles'],
      ['scenes','生活场景','了解工作、人际关系与生活变化','compass']
    ]],
    ['帮助和说明', [
      ['safety','安全支持','在需要时获取现实支持','heart-handshake'],
      ['method','方法说明','题库、回答和解读规则','shield-check'],
      ['version','核对解读版本','核对公开文件和发布记录','file-check-2'],
      ['about','关于 DegenDNA','了解产品和使用边界','heart']
    ]]
  ];
  return shell([
    el('header',{class:'workspace-head'},el('div',{},[el('h2',{},'我的'),el('p',{},'无需登录即可使用。主动保存的自查和练习只留在当前浏览器。')])),
    draftBanner(),
    ...sections.map(([title,items])=>el('section',{class:'me-section'},[
      el('h3',{},title),
      el('div',{class:'me-list'},items.map(([route,label,desc,symbol])=>
        el('button',{'data-destination':route,onclick:()=>route==='habits'?openHabits():setRoute(route)},[
          icon(symbol),el('span',{},[el('strong',{},label),el('small',{},desc)]),icon('arrow-up-right')
        ])))
    ]))
  ]);
}

function assessmentRail() {
  const report = state.lastResult;
  const assessment = getActiveAssessment();
  const entries = report ? [
    ['result', '本次概览'], ['report-actions', '行动建议'], ['report-evidence', '分组依据'],
    ['report-review', '前后对照'], ['report-files', '保存与导出']
  ] : [...assessment.domains.map((d, i) => ['group-' + i, d.label]), ['context', '生活影响与提交']];
  return el('aside', {class: 'status-panel'}, [
    el('nav', {class: 'status-card assessment-index', 'aria-label': report ? '报告目录' : '答题目录'}, [
      el('small', {}, `${assessment.scope} · ${assessment.items.length} 题`),
      el('h2', {}, assessment.title),
      ...entries.map(([id, label]) => el('button', {
        onclick: () => focusSection(document.getElementById(id))
      }, [el('span', {}, label), icon('arrow-down-right')]))
    ]),
    el('section', {class: 'privacy-note'}, [
      icon('lock-keyhole'), el('strong', {}, '仅在当前浏览器处理'),
      el('span', {}, report ? '展开每一组可核对原题和回答。报告含私人信息，请谨慎保存。' :
        '可以跳过没有经历的情境。离开前如需续答，可在题目末尾主动保存草稿。')
    ])
  ]);
}

function statusRail() {

  const latest = getRecords({latest:true});
  const dims = latest?.domains || [];

  return el("aside", { class: "status-panel" }, [
    el("div", { class: "account-chip" }, [
      el("span", { class: "shield-dot" }, icon("shield-check")),
      el("span", {}, [
        el("strong", {}, "你的私人空间"),
        el("small", {}, "可匿名使用 · 答案不上传")
      ]),
      el("i", {})
    ]),
    el("section", { class: "status-card" }, [
      el("div", { class: "card-head" }, [
        el("h2", {}, "最近状态"),
        el("button", { onclick: () => setRoute("records"), "aria-label": "查看记录" }, icon("arrow-up-right"))
      ]),
      el("div", { class: "score-row" }, [
        el("div", {}, [
          el("span", {}, state.recordsError ? '本机记录暂时无法读取' : latest ? latest.title : state.route === 'library' ? '还没有心理自测记录' : '还没有自测记录'),
          el("strong", {}, latest ? "回答画像" : "从了解开始"),
          el("small", {}, latest ? `${latest.answered}/${latest.totalItems} 项有效回答` : "按照自己的节奏就好")
        ]),
        el("span", { class: "empty-state-icon" }, icon("sprout"))
      ])
    ]),
    el("section", { class: "status-card" }, [
      el("div", { class: "card-head" }, [
        el("h2", {}, latest ? "同项复测" : "一次小小的开始"),
        icon("leaf")
      ]),
      latest ? el("p", {}, "同模块、同版本、相同已答项目才作描述性回看。不把不同自测混成一个健康分数。") : el("p", {}, "留几分钟给自己。不必急着找到答案，也不用追求一个漂亮的分数。"),
      el("button", { class: "text-action", onclick: () => selectAssessment(latest?.id || "quick", "assessment") }, [el("span", {}, latest ? "再做一次" + latest.title : "做一次快速自查"), icon("arrow-right")])
    ]),
    el("section", { class: "status-card" }, [
      el("h2", {}, dims.length ? "近期维度" : "在这里，你可以"),
      dims.length ? el("div", { class: "snapshot-list" }, dims.slice(0, 4).map((dim) => el("p", {}, `${dim.label}：${dim.interpretable ? `${dim.frequent}/${dim.answered} 项较常出现` : "回答覆盖不足"}`))) : el("ol", { class: "gentle-steps" }, ["选择想了解的状态", "按真实感受回答", "给自己一个小行动"].map((text) => el("li", {}, text)))
    ]),
    el("section", { class: "privacy-note" }, [
      icon("lock-keyhole"),
      el("strong", {}, "保存与否，由你决定"),
      el("span", {}, "自测默认不保存。主动保存的记录只留在当前浏览器。")
    ])
  ]);
}

function setTheme(theme) {
  if (!themes.some((item) => item.id === theme)) return;
  state.theme = theme;
  try { localStore.setItem(themeKey, theme); } catch { /* Theme works without storage. */ }
  const url = new URL(location.href);
  url.searchParams.set("theme", theme);
  history.replaceState(null, "", url);
  document.body.dataset.theme = theme;
  document.querySelector(".product-shell").className = `product-shell theme-${theme}`;
  const scene = document.querySelector('.theme-scene');
  if (scene) scene.replaceWith(themeScene());
  document.querySelector('.compact-themes').replaceWith(compactThemeSwitch());
  document.querySelector('.compact-themes .active').focus({preventScroll:true});
}

function themeScene() {
  const image = productBuild.mode === 'web' ?
    el('img',{class:'intro-art',src:new URL('../assets/' + state.theme + '.png',import.meta.url),alt:''}) : null;
  return el('div',{class:'theme-scene','aria-hidden':'true'},image);
}

function homeView() {
  const active = getActiveAssessment();
  const modules = ['fomo','loss','quick','sleep'].map(id=>assessmentMap[id]);
  const resume = habitLinks(el,icon,openHabits,'home');
  const latest = getRecords({latest:true});
  const tools = [
    ['trading','交易改善',tradingTopics.length + ' 个情境 · ' + (tradingTopics.length+1) + ' 套自查','chart-no-axes-combined'],
    ['library','心理自测',mentalModules.length + ' 套心理与生活自查','brain'],
    ['play','交易风格','8 题生成趣味风格卡','sparkles'],
    ['reset','复盘工具',resetTools.length + ' 个暂停与复盘工具','leaf']
  ];
  return shell([
    el('section',{class:'home-hero'},[
      helix(el),
      el('div',{class:'hero-copy'},[
        el('div',{class:'hero-kicker'},[icon('activity'),'交易前检查']),
        el('h1',{},['下单前，',el('span',{},'先看清自己。')]),
        el('p',{},'用 4 个问题，核对资金来源、交易动机、判断边界和注意力。'),
        el('div',{class:'hero-actions'},[
          el('button',{class:'primary', onclick:()=>setRoute('pretrade')},['开始检查',icon('arrow-right')]),
          resume || el('small',{},[icon('lock-keyhole'),'仅本页可见，不保存'])
        ])
      ])
    ]),
    draftBanner(),
    latest ? el('section',{class:'resume-report status-panel'},[
      icon('book-open'),el('span',{},'本机有已保存的自查'),
      el('button',{class:'text-action',onclick:()=>selectAssessment(latest.id,'assessment')},['再做一次上次的自查',icon('arrow-right')])
    ]) : null,
    el('div',{class:'home-heading'},[
      el('h2',{},'探索工具'),
      el('button',{onclick:()=>openHabits()},[icon('bookmark'),'我的练习',icon('arrow-right')])
    ]),
    el('section',{class:'product-lines','aria-label':'选择产品入口'},tools.map(([route,title,copy,symbol])=>
      el('button',{class:'product-line','data-entry':route,onclick:()=>setRoute(route)},[
        el('span',{class:'tool-glyph'},icon(symbol)),toolArt(el,route),icon('arrow-up-right'),
        el('h3',{},title),el('p',{},copy)
      ]))),
    el('div',{class:'home-heading'},[
      el('h2',{},'最近遇到了什么？'),
      el('button',{onclick:()=>setRoute('library')},['浏览自测',icon('arrow-right')])
    ]),
    el('section',{class:'journey-grid','aria-label':'从最近的一件事开始'},topicJourneys.map(j=>
      el('button',{onclick:()=>selectAssessment(j.id,'assessment')},[
        icon(moduleSymbol(j.id)),el('span',{},j.label),icon('chevron-right')
      ]))),
    el('h2',{class:'preview-title'},'选一套，试答第一题'),
    el('section',{class:'module-showcase'},modules.map(m=>moduleTile(m,m.id===active.id))),
    previewQuestion(active)
  ]);
}

function compactThemeSwitch() {
  return el("div", { class: "compact-themes", "aria-label": "切换视觉模板" }, themes.map((theme) =>
    el("button", {
      class: state.theme === theme.id ? "active" : "",
      title: theme.name,
      "aria-pressed": state.theme === theme.id ? "true" : "false",
      "aria-label": theme.name,
      onclick: () => setTheme(theme.id)
    }, [icon(theme.icon), el("span", {}, theme.name)])
  ));
}

function moduleTile(module, active = false) {
  return el("button", {
    class: `soft-module accent-${module.accent} ${active ? "active" : ""}`,
    "aria-pressed": active ? "true" : "false",
    onclick: () => selectAssessment(module.id, state.route === "home" ? "home" : "assessment")
  }, [
    el("span", { class: "module-symbol" }, icon(moduleSymbol(module.id))),
    el("span", { class: "module-category" }, module.enTitle),
    el("h3", {}, ({trading: "交易心理自查", stress: "压力与恢复", mood: "情绪状态觉察", sleep: "睡眠与精力"})[module.id] || shortTitle(module.title)),
    el("p", {}, shortSubtitle(module)),
    module.safetyOnly ? null : el("small", {class:"tile-scope"}, module.scope),
    el("div", { class: "tile-foot" }, [
      el("span", {}, [icon("clock-3"), module.safetyOnly ? "随时查看" : `${module.items.length} 题 · 约 ${module.minutes} 分钟`]),
      el("b", {}, icon("arrow-up-right"))
    ])
  ]);
}

function moduleSymbol(id) {
  return ({ digital: "newspaper", selfview: "heart", workbound: "battery-charging", fomo: "users", loss: "life-buoy", marketbound: "clock-3", execution: "list-checks", trading: "chart-no-axes-combined", stress: "sprout", mood: "smile", sleep: "moon", quick: "scan-heart", anxiety: "wind", recovery: "battery-charging", support: "hand-heart", safety: "heart-handshake" })[id] || "activity";
}

function shortTitle(title) {
  return title.replace("检测", "").replace("自查", "");
}

function shortSubtitle(module) {
  const copy = {
    stress: "分开观察任务负担和可获得的恢复空间",
    mood: "观察近期情绪体验与日常行动",
    sleep: "记录睡眠体验与日间困倦",
    quick: "从近期体验开始，不给自己下结论",
    anxiety: "观察担心、检查行为和身体紧张",
    recovery: "了解恢复机会和现实阻碍",
    support: "观察关系中的支持和求助顾虑"
  };
  return copy[module.id] || module.subtitle;
}

function previewQuestion(assessment) {
  const item = assessment.items[0];
  return el("section", { class: `question-preview accent-${assessment.accent}` }, [
    el("div", { class: "preview-top" }, [
      el("span", {}, `问题预览 · ${assessment.title}`),
      el("div", { class: "mini-progress" }, [
        el("small", {}, `${assessment.items.length} 道原创题目`),
        icon("sparkles")
      ])
    ]),
    el("div", { class: "preview-body" }, [
      el("div", { class: "preview-question" }, [
        el("h3", {}, item.text),
        el("p", {}, `${assessment.scope}，这种情况出现的频率是？`),
        el("div", { class: "preview-options", role: "radiogroup", "aria-label": "预览题回答" }, responseScale.map((option) => previewOption(option, item))),
        el("div", { class: "preview-bottom" }, [
          el("button", { class: "primary", onclick: () => { state.route = "assessment"; render(); window.scrollTo(0, 0); } }, [el("span", {}, "开始完整自查"), icon("arrow-right")]),
          el("span", {}, "原创自查工具，尚未经临床验证")
        ])
      ]),
      el("div", { class: "preview-visual", "aria-hidden": "true" }, [
        icon(moduleSymbol(assessment.id)),
        el("span", { class: "quiet-number" }, String(assessment.items.length).padStart(2, "0")),
        el("span", {}, "QUESTIONS"),
        el("p", {}, "了解自己，\n不必急于定义自己。")
      ])
    ])
  ]);
}

function previewOption(option, item) {
  const selected = state.answers[item.id] === option.value;
  return el("button", { class: `preview-option ${selected ? "selected" : ""}`, role: "radio", "aria-checked": selected ? "true" : "false", onclick: () => { state.answers[item.id] = option.value; render(); } }, [
    el("span", { class: "radio-dot" }),
    el("b", {}, option.zh)
  ]);
}

const mentalModules = assessments.filter(a => !a.safetyOnly && !isTrading(a));
function libraryFilters(list) {
  const categories = ['心理自测', '日常状态', '生活场景', '全部自查'];
  const matches = (item, name) => {
    if (name === '全部自查') return true;
    if (isTrading(item)) return false;
    if (name === '心理自测') return true;
    return (item.category === '生活场景' ? '生活场景' : '日常状态') === name;
  };
  const buttons = categories.map((name, index) => el('button', {
    'aria-pressed': String(!index), onclick: () => {
      buttons.forEach((btn, i) => btn.setAttribute('aria-pressed', String(i === index)));
      document.querySelectorAll('.library-grid .soft-module').forEach((tile, i) => {
        tile.hidden = !list[i].safetyOnly && !matches(list[i], name);
      });
    }
  }, `${name} ${list.filter(item => !item.safetyOnly && matches(item, name)).length}`));
  return el('nav', {class: 'library-filters', 'aria-label': '按主题筛选自查'}, buttons);
}

function libraryView(filter = null) {
  const list = filter === 'scenes' ? assessments.filter(item => item.category === '生活场景') : assessments;
  return shell([
    el("section", { class: "workspace-head library-head" }, [
      themeScene(),
      el("div", {}, [
        el("h2", {}, filter === 'scenes' ? '从生活里的一件事开始' : "心理自测"),
        el("p", {}, filter === 'scenes' ? '六套原创自查，每套 24 题、6 个观察角度。工作、信息、行动、关系、自我评价和生活变化，可以分开慢慢了解。' : "从情绪、睡眠、压力或最近的一件事开始。无需交易经历，回答默认不保存。")
      ]),
      el("button", { class: "ghost-action", onclick: () => setRoute("method") }, "查看方法")
    ]),
    !filter ? libraryFilters(list) : null,
    !filter ? el('button', {class:'library-trading', onclick:()=>setRoute('trading')}, [
      '想了解交易习惯？前往交易改善', icon('arrow-up-right')
    ]) : null,
    el("section", { class: "library-grid" }, list.map(module => {
      const tile = moduleTile(module, module.id === state.activeAssessmentId);
      tile.hidden = !filter && isTrading(module);
      return tile;
    }))
  ]);
}

function showGroup(group) {
  for (const section of group.parentElement.children) section.hidden = state.groupMode && section !== group;
}

function focusSection(target) {
  const group = target?.closest('.question-set');
  if (group?.hidden) showGroup(group);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'start' });
}

function progressTracker(assessment) {
  const count = el('span', { role: 'status' });
  const bar = el('span');
  const groups = assessment.domains.map((domain, i) => el('option', { value: 'group-' + i }));
  const picker = el('select', { 'aria-label': '跳到题组或提交区', onchange: () => {
    focusSection(document.getElementById(picker.value));
    picker.value = '';
  } }, [
    el('option', { value: '', disabled: true, selected: true }, '选择题组'),
    ...groups, el('option', { value: 'context' }, '生活影响与提交')
  ]);
  const remaining = () => assessment.items.find(item => !Object.hasOwn(state.answers, item.id));
  const next = el('button', { onclick: () => {
    const item = remaining();
    focusSection(document.getElementById(item ? 'card-' + item.id : 'context'));
  } });
  const submit = el('button', { class: 'primary', onclick: () => completeAssessment(assessment) });
  function update() {
    const total = assessment.items.length;
    const visited = items => items.filter(item => Object.hasOwn(state.answers, item.id)).length;
    const done = visited(assessment.items);
    const skipped = assessment.items.filter(item => state.answers[item.id] === 'skip').length;
    count.textContent = `有效 ${done - skipped} · 跳过 ${skipped} · 未答 ${total - done}`;
    bar.style.width = `${100 * done / total}%`;
    groups.forEach((option, i) => {
      const {label, items} = assessment.domains[i];
      option.textContent = `${i + 1}. ${label}（已选 ${visited(items)}/${items.length}）`;
    });
    next.textContent = done === total ? '前往提交' : '首道未答';
    submit.disabled = !done;
    submit.textContent = done === total ? '生成回答画像' : `查看已答 ${done} 题的结果`;
  }
  update();
  const strip = el('nav', {class: 'answer-nav', 'aria-label': '答题进度与跳转'}, [
    el('strong', {}, assessment.scope), count, picker, next,
    el('div', {class: 'progress-line'}, bar)
  ]);
  return {strip, update, submit};
}

function questionSets(assessment, update) {
  let number = 0;
  const jump = (id,label) => el('button',{class:'secondary',onclick:()=>focusSection(document.getElementById(id))},label);
  const sections = assessment.domains.map((domain, i) => {
    const final = i + 1 === assessment.domains.length;
    return el('section', {class:'question-set',hidden:state.groupMode && i !== 0}, [
      el('header', {class:'question-group',id:'group-' + i,tabindex:'-1'}, [
        el('h3',{},`${i + 1} / ${assessment.domains.length} · ${domain.label}`), el('p',{},domain.meaning)
      ]),
      ...domain.items.map(item=>questionCard(item,number++,update)),
      el('div',{class:'group-paging'},[
        i ? jump('group-' + (i-1),'上一组') : null,
        final ? jump('context','生活影响与提交') : jump('group-' + (i+1),'下一组')
      ])
    ]);
  });
  const mode = el('button',{class:'group-toggle','aria-pressed':state.groupMode,onclick:()=>{
    state.groupMode = !state.groupMode;
    mode.setAttribute('aria-pressed',String(state.groupMode));
    const firstOpen = sections.find(section=>!section.hidden &&
      [...section.querySelectorAll('.scale-row')].some(row=>!row.querySelector(':checked')));
    showGroup(firstOpen || sections[0]);
  }}, [icon('list-checks'),'每次只看一组']);
  return el('div',{class:'question-flow'},[
    mode, el('div',{class:'questions'},sections)
  ]);
}

function assessmentView() {
  const assessment = getActiveAssessment();
  if (assessment.safetyOnly) return safetyView();
  const tracker = progressTracker(assessment);
  return shell([
    el("section", { class: `test-panel accent-${assessment.accent}`, hidden: Boolean(state.lastResult) }, [
      el('div', { class: 'test-head' }, [
        isTrading(assessment)
          ? el('button', { class: 'ghost-action', onclick: () => openPractice(assessment.id) }, '返回交易改善')
          : el('button', { class: 'ghost-action', onclick: () => setRoute('library') }, '返回心理自测'),
        el('div', {}, [
          el('h2', {}, assessment.title),
          el('p', {}, `${assessment.scope} · ${assessment.domains.length} 组 ${assessment.items.length} 题 · 约 ${assessment.minutes} 分钟`)
        ])
      ]),
      el('section', {class: 'recall-note'}, [
        el('strong', {}, '作答前，先回想' + assessment.scope),
        el('p', {}, recallGuide[assessment.id]),
        el('p', {}, '按实际发生的频率选择。没遇到相应情境、无法判断或不想回答时，可以跳过。'),
        el('details', {}, [el('summary', {}, '怎样区分“从不”和“跳过”？'),
          el('p', {}, '有相应机会，但描述的事一次也没发生，选“从不”。没有相应机会，选“不适用 / 不愿回答”。跳过和留空都不计入频率。'),
          el('p', {}, isTrading(assessment)
            ? '例如，看到行情波动但从没因此改变计划，可选“从不”。期间没有看行情，则可以跳过相关题。'
            : '例如，问到需要帮助时是否求助。如果曾需要帮助但一次都没开口，可选“从不”。如果这段时间没有这种需要，可以跳过。'),
          assessment.introduction ? el('p', {}, assessment.introduction) : null
        ]),
        el('small', {}, '成人原创自查 · 尚未经临床验证 · 默认不保存')
      ]),
      safetyQuestion(), tracker.strip,
      questionSets(assessment, tracker.update),
      el('div',{class:'care-options'},[
        el('button',{class:'secondary',onclick:()=>{
          try { writeDraft(assessment.id,state.answers,state.context,localStore);state.storageError='草稿已主动保存在本机（未加密）。安全支持问题的回答不会保存。'; } catch {state.storageError='草稿未能保存，请检查浏览器存储权限。';}render();
        }},'保存草稿，稍后继续'),
        el('button',{class:'secondary',onclick:()=>{try{localStore.removeItem(DRAFT_KEY);state.storageError='已删除本机续答草稿，当前页面回答仍保留。';}catch{state.storageError='删除失败，请检查浏览器存储权限。';}render();}},'删除续答草稿')
      ]),
      state.storageError ? el('p',{role:'status'},state.storageError) : null,
      contextPanel(),
      el("div", { class: "submit-panel" }, [
        el("label", { class: "local-toggle" }, [
          el("input", { type: "checkbox", checked: state.saveLocal, onchange: (event) => { state.saveLocal = event.target.checked; } }),
          el("span", {}, "保存报告与回答依据到本地浏览器（共用设备请谨慎）")
        ]),
        tracker.submit
      ])
    ]),
    state.lastResult ? resultPanel(state.lastResult) : null
  ]);
}

function questionCard(item, index, update) {
  return el("fieldset", { class: "question-card", id: "card-" + item.id, tabindex: "-1" }, [
    el("legend", { class: "question-title" }, [
      el("span", {}, String(index + 1).padStart(2, "0")),
      el("h3", {}, item.text)
    ]),
    item.observes ? el('details', {class:'item-purpose'}, [el('summary', {}, '这题在了解什么？'), el('p', {}, item.observes)]) : null,
    el("div", { class: "scale-row" }, responseScale.map((option) =>
      el("label", { class: state.answers[item.id] === option.value ? "selected" : "" }, [
        el("input", {
          type: "radio",
          name: item.id,
          value: option.value,
          checked: state.answers[item.id] === option.value,
          onchange: event => {
            state.answers[item.id] = option.value;
            state.lastResult = null;
            state.savedThisRun = false;
            const row = event.target.closest(".scale-row");
            row.querySelector(".selected")?.classList.remove("selected");
            event.target.closest("label").classList.add("selected");
            update();
          }
        }),
        el("span", {}, option.zh)
      ])
    ))
  ]);
}

function safetyQuestion() {
  return el("fieldset", { class: "context-question" }, [
    el("legend", {}, "在这次自查的观察期内，你是否出现过伤害自己、结束生命，或希望自己不再醒来的想法？即使很少也算。"),
    el("p", {}, "这项不计分、不保存。选择“有过”会先打开支持页，不意味着系统判断你处于即时危险。"),
    el("div", { class: "context-options" }, [["no", "没有"], ["yes", "有过，先看看支持"], ["skip", "不愿回答"]].map(([value, label]) => el("label", {}, [
      el("input", { type: "radio", name: "safety", value, checked: state.context.safety === value, onchange: () => {
        state.context.safety = value;
        state.lastResult = null;
        if (value === "yes") {
          state.answers = {};
          state.context = {};
          state.saveLocal = false;
          state.savedThisRun = false;
          setRoute("safety");
        }
      } }), label
    ])))
  ]);
}

function contextPanel() {
  return el("section", { class: "context-panel", id: "context", tabindex: "-1" }, [
    el("h3", {}, "把回答放回生活里"),
    el("p", {}, "以下信息可选，不与频率回答相加。没有提供时，结果会保留判断。"),
    ...contextQuestions.map((question) => el("fieldset", { class: "context-question" }, [
      el("legend", {}, question.text),
      el("div", { class: "context-options" }, question.options.map(([value, label]) => el("label", {}, [
        el("input", { type: "radio", name: `context-${question.id}`, value, checked: state.context[question.id] === value, onchange: () => {
          state.context[question.id] = value; state.lastResult = null; state.savedThisRun = false;
        } }), label
      ])))
    ]))
  ]);
}

function completeAssessment(assessment) {
  const result = scoreAssessment(assessment, state.answers, state.context);
  if (result.safetyTriggered) { state.route = "safety"; state.lastResult = null; render(); return; }
  state.lastResult = result;
  try { const draft=readDraft(localStore);if(draft?.id===assessment.id)localStore.removeItem(DRAFT_KEY); }catch{}
  state.storageError = "";
  state.savedThisRun = state.saveLocal ? saveRecord(result) : false;
  render();
  requestAnimationFrame(() => focusSection(document.getElementById("result")));
}

function resultPanel(result) {
  if (!isCurrentRecord(result)) return el("p", {}, "旧版结果不作新版解释，请重新自查。旧记录仍保留在本地。" );
  const previous = previousComparableRecord(result, getRecords({id:result.id}));
  return reportView(el, result, {
    previous, recordDate, focusSection, setRoute, tools: priority => recommendedTools(result, priority),
    saved: state.savedThisRun, error: state.storageError || state.recordsError,
    openTool, backToTrading: isTrading(assessmentMap[result.id]) ? () => openPractice(result.id) : null,
    icon, practice: openPractice, openHabits,
    downloadCard: text => downloadFile('degendna-action.txt', text, 'text/plain;charset=utf-8'),
    edit: state.route !== 'assessment' ? null : () => {
      state.lastResult = null;
      state.savedThisRun = false;
      state.saveLocal = false;
      state.storageError = '';
      render();
      const missing = getActiveAssessment().items.find(item => !Object.hasOwn(state.answers, item.id));
      focusSection(document.getElementById(missing ? 'card-' + missing.id : 'group-0'));
    },
    download: () => downloadFile(`degendna-${result.id}-private.txt`, privateReportText(result), 'text/plain;charset=utf-8'),
    save: () => {
      if (!confirm('将报告和回答依据保存在当前浏览器？本地没有加密，共用设备请谨慎。')) return;
      state.storageError = '';
      state.savedThisRun = saveRecord(result);
      render();
      focusSection(document.getElementById('report-files'));
    }
  });
}

function recordsView() {
  const records = getRecords();
  const profile = buildCompositeProfile(records);
  const damaged = records.filter(r=>r.damaged).length;
  profile.legacyCount -= damaged;
  const modules = assessments.filter(a=>!a.safetyOnly && records.some(r=>r.id===a.id));
  if(state.recordsFilter!=='all'&&!modules.some(a=>a.id===state.recordsFilter))state.recordsFilter='all';
  const visible = records.filter(r=>state.recordsFilter==='all'||r.id===state.recordsFilter);
  return shell([
    el("section", { class: "workspace-head records-head" }, [
      el("div", {}, [
        el("h2", {}, "本地复测记录"),
        el("p", {}, "记录含回答依据，只在当前浏览器。不是加密保险箱，共用设备请谨慎；不会与钱包绑定。"), el("button",{class:"secondary",onclick:()=>setRoute("privacy")},"隐私、备份与全部清除")
      ]),
      records.length ? el("button", { class: "ghost-action", onclick: () => { if (confirm("清除这个浏览器中的全部自测记录？此操作无法撤销。")) { try { localStore.removeItem(storageKey); state.lastResult = null; render(); } catch { alert("未能清除，请检查浏览器存储权限。"); } } } }, "清除记录") : null
    ]),
    el("p", { class: "note-band" }, state.recordsError ? "记录数量暂不可读取，请先查看下方提示。现有数据不会被新报告覆盖。" : `已保存 ${profile.modules.length} 类新版自查。不计算跨模块健康总分。${profile.legacyCount ? `另有 ${profile.legacyCount} 条旧版记录，保留原始存储，不沿用其分级，也不混入新版比较。` : ""}`),
    state.recordsError ? el('p',{role:'alert'},state.recordsError) : null,
    damaged ? el('p',{role:'alert'},damaged+' 份报告的回答依据不完整，已暂停写入。请保留原文件，核对后再单独删除或恢复有效备份。') : null,
    records.length ? el('div',{class:'records-toolbar'},[
      el('label',{},[el('span',{},'按测评筛选'),el('select',{'aria-label':'按测评筛选',onchange:e=>{state.recordsFilter=e.target.value;state.lastResult=null;render();document.querySelector('.records-toolbar select')?.focus({preventScroll:true});}},[
        el('option',{value:'all',selected:state.recordsFilter==='all'},`全部记录（${records.length}）`),
        ...modules.map(a=>el('option',{value:a.id,selected:state.recordsFilter===a.id},`${a.title}（${records.filter(r=>r.id===a.id).length}）`))
      ])]),el('p',{role:'status'},`显示 ${visible.length} 份，按报告生成日期从新到旧。只概括各次回答，不形成跨测评人格画像。`)
    ]) : null,
    records.length
      ? el("div", { class: "record-list" }, visible.map(recordCard))
      : !state.recordsError ? el("div", { class: "empty" }, [el('p',{},'还没有本地记录。完成自测后，可主动选择保存；匿名使用也能保存。登录不会自动恢复其他设备的记录。'),el('button',{class:'secondary',onclick:()=>setRoute('library')},'选择一套自查'),el('button',{class:'secondary',onclick:()=>setRoute('privacy')},'恢复已有加密备份')]) : null,
    state.lastResult ? resultPanel(state.lastResult) : null
  ]);
}

function recordDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN') : '日期不可用';
}

function recordCard(record) {
  const current = !record.legacy;
  const remove = () => {
    if (!confirm('删除这份自查报告？此操作无法撤销。')) return;
    try {
      const records = getRawRecords();
      if (state.recordsError) throw Error();
      const source = recordSources.get(record);
      const target = records.findIndex(r=>r.id===source.id && r.createdAt===source.createdAt &&
        JSON.stringify(r)===JSON.stringify(source));
      if (target<0) { alert('这份记录已变更，请重新核对。'); render(); return; }
      records.splice(target,1);
      localStore.setItem(storageKey,JSON.stringify(records));
      state.lastResult=null;
      render();
    } catch { alert('删除失败，请检查浏览器存储权限。'); }
  };
  return el("article", { class: "record-card" }, [
    el("div", {}, [
      el("h3", {}, record.title),
      el("p", {}, recordDate(record.createdAt)),
      current ? el('p',{class:'record-state'},currentState(record).title) : null,
      el("small", {}, current ? `${record.answered}/${record.totalItems} 项有效回答 · ${record.version}` : record.damaged ? "回答依据不完整，未生成解读" : "旧版记录，保留原始数据")
    ]),
    el('div',{class:'record-actions'},[
    current ? el("button", { class: "secondary", onclick: () => { state.lastResult = record; state.storageError = ""; state.savedThisRun = true; render(); document.querySelector("#result")?.scrollIntoView({ block: "start" }); } }, "查看报告") : null,
    current ? el('button',{class:'secondary',onclick:()=>selectAssessment(record.id,'assessment')},'同项复测') : null,
    current ? el('button',{class:'secondary',onclick:()=>downloadFile(`degendna-${record.id}-private.txt`,privateReportText(record),'text/plain;charset=utf-8')},'导出这份') : null,
    el('button',{class:'ghost-action',onclick:remove},'删除这份')
    ])
  ]);
}

function safetyView() {
  return shell([
    el("section", { class: "safety-hero" }, [
      el("p", { class: "system-label" }, "安全支持"),
      el("h2", {}, "如果你现在撑不住，先不要一个人扛。"),
      el("p", {}, "先暂停会加重困扰的信息输入，尽可能去有人陪伴且安全的地方。这个页面不评分，也不判断危险等级。出现过相关想法，值得尽早获得支持；若你此刻可能伤害自己、无法保持安全，请立即联系当地紧急服务或去最近的急诊。")
    ]),
    el("section", { class: "support-grid" }, [
      safetyStep("1", "联系一个人", "给一个可信任的人打电话或发消息，让 TA 现在陪你，哪怕只是保持通话。"),
      safetyStep("2", "降低危险", "远离危险环境，请可信任的人协助保管可能伤害自己的物品，尽量不要独处。涉及处方药时，不要自行改变用药安排。"),
      safetyStep("3", "寻求即时帮助", "如果你已经有具体计划、工具或强烈冲动，请立刻联系当地紧急服务，或去最近的急诊。")
    ]),
    el("section", { class: "copy-box" }, [
      el("h2", {}, "可以直接发给朋友的话"),
      el("p", { id: "friend-message" }, "我现在状态很不好，可能需要你陪我一下。你能不能现在联系我，或者过来陪我一会儿？"),
      el("button", {
        class: "primary",
        onclick: async () => {
          try {
            if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
            await navigator.clipboard.writeText(document.querySelector("#friend-message").textContent);
            alert("已复制。请现在发给一个可信任的人。");
          } catch { alert("复制未成功。可以选中上面的文字手动复制，也可以直接打电话联系对方。"); }
        }
      }, "复制这句话")
    ])
  ]);
}

function safetyStep(number, title, copy) {
  return el("article", { class: "support-card" }, [
    el("span", {}, number),
    el("h3", {}, title),
    el("p", {}, copy)
  ]);
}

function aboutView() {
  return shell([
    el("section", { class: "about-letter", "aria-label": "关于石头与 DegenDNA" }, [
      el("p", { class: "system-label" }, "A NOTE FROM STONE / 写给来到这里的你"),
      el("h2", {}, "为什么我做 DegenDNA？"),
      el("p", { class: "about-lead" }, "市场会波动，钱包会回撤，人也要好好休息。"),
      el("p", {}, "我是石头，DegenDNA 的创建者。我平时研究 AI Agent、自动交易、预测市场和链上数据，也喜欢用小工具观察市场、观察自己。"),
      el("h3", {}, "从看钱包，到看见钱包背后的人"),
      el("p", {}, "DegenDNA 最初是一个用代码和抽象感对抗情绪低谷的加密实验。币圈里的盈亏、波动、错过机会和追高回撤，很容易把人的情绪越拉越紧。我想做一点有趣的东西，让大家能笑着看见自己的交易习惯，也记得好好爱自己。"),
      el("blockquote", {}, "它可以吐槽你的钱包，但不会定义你的人生。"),
      el("p", {}, "走到现在，我想把这份关心放得更近一些。除了交易，我们也会疲惫、睡不好、被压力推着走。于是有了 Mental Lab：留一块安静的地方，让你慢下来，听听自己最近的感受，看看身边还有哪些支持。"),
      el("h3", {}, "我希望你带走的，是对自己多一点理解"),
      el("p", {}, "一次回答不该把人定型，账户余额也不能衡量一个人的价值。我希望这份自查能帮你说清最近的处境，找到一个愿意尝试的小行动；需要帮助时，也更愿意向可信任的人和专业人士开口。"),
      el("p", {}, "这里使用原创题目，尚未经临床验证，不提供诊断。回答默认不上传、不保存；是否把报告留在当前浏览器，由你自己决定。"),
      el("p", { class: "about-signature" }, "愿你关心市场的时候，也别忘了关心自己。—— 石头")
    ]),
    el("section", { class: "about-follow", "aria-label": "关注石头的推特" }, [
      el("p", { class: "system-label" }, "LET’S STAY IN TOUCH"),
      el("h2", {}, "在推特，继续聊聊。"),
      el("p", {}, "如果你也关注 AI Agent、链上探索，或者喜欢这种认真做一点小产品的尝试，欢迎来我的 X（推特）主页看看。产品建议、使用感受，或一个新的想法，都欢迎和我交流。"),
      el("a", { class: "about-x-link", href: "https://x.com/Stone141319", target: "_blank", rel: "noopener noreferrer" }, "去 X 关注石头 · @Stone141319 ↗"),
      el("small", {}, "关注随意，自查始终向你开放。")
    ])
  ]);
}

function methodView() {
  return shell([
    el("section", { class: "workspace-head" }, [
      el("div", {}, [
        el("h2", {}, "方法说明"),
        el("p", {}, "严谨的第一步，是承认边界：这不是诊断，也不替代专业评估。")
      ])
    ]),
    el("section", { class: "method-grid" }, [
      infoBlock("原创题库", "题目围绕情绪、焦虑、压力、睡眠、恢复力、社交支持、交易心理和安全信号自研，不复制标准量表原题。"),
      infoBlock("描述性多维报告", "不设健康总分或临床轻中重阈值。困扰与资源分开，解释能追溯到具体回答；生活影响、时间和变化独立呈现。内容组尚不是已验证的心理学分量表。"),
      infoBlock("安全优先", "任何频率的自伤想法都先提供支持，不预测危险高低。资金伤害和日间困倦单独提示，不能据此推断自伤。"),
      infoBlock("隐私默认", "自查在浏览器内完成。草稿和报告由你主动保存，登录账号不会同步它们。可在“隐私与备份”中加密导出，或确认后清除本机记录。")
    ]),
    el("section", { class: "split-section" }, [
      el("div", {}, [
        el("h2", {}, "为什么不用标准量表原题？"),
        el("p", {}, "标准量表有自己的版权、授权、使用场景和解释边界。这个产品的定位是原创自测和早期觉察，因此采用自研题库，并把结果语言限制在“近期状态提示”。")
      ]),
      el("div", {}, [
        el("h2", {}, "什么时候该找专业帮助？"),
        el("p", {}, "如果低落、焦虑、失眠、冲动交易或自责已经持续影响生活，或者出现任何自伤念头、具体计划、无法保证安全的冲动，请优先联系专业人士、当地紧急服务或身边可信任的人。")
      ])
    ]),
    el("section", { class: "note-band" }, "原创不等于科学有效，也不构成版权法律保证。本版完成内容与规则审阅，尚需独立专业人员审阅、目标用户认知访谈、试测及信效度研究。适用于成年人自我观察，不用于诊断、治疗决策或人员筛选。"),
    el("ul", {}, sources.map((source) => el("li", {}, el("a", { href: source.url, target: "_blank", rel: "noopener noreferrer" }, source.title))))
  ]);
}

function infoBlock(title, copy) {
  return el("article", { class: "info-block" }, [
    el("h3", {}, title),
    el("p", {}, copy)
  ]);
}

function draftBanner() {
  const d=readDraft(localStore);
  if(!d)return null;
  return el('section',{class:'note-band'},[
    el('p',{},`本机有一份你主动保存的草稿：${assessmentMap[d.id].title} · ${new Date(d.at).toLocaleString('zh-CN')}`),
    el('button',{class:'secondary',onclick:()=>{state.activeAssessmentId=d.id;state.groupMode=false;state.answers=d.answers;state.context=d.context;state.lastResult=null;state.saveLocal=false;state.savedThisRun=false;state.route='assessment';render();window.scrollTo(0,0);}},'继续这份草稿')
  ]);
}
function recommendedTools(result, priority) {
  const primary=priority || assessmentMap[result.id]?.tool || topicJourneys.find(j=>j.id===result.id)?.tool || (result.id==='sleep'?'sleep':'daily');
  return [...new Set([primary,'daily'])].map(id=>resetTools.find(t=>t.id===id)).filter(Boolean);
}

function render() {
  const focus = document.activeElement;
  const focusName = focus?.getAttribute("name");
  const focusValue = focus?.getAttribute("value");
  document.body.dataset.theme = state.theme;
  try { app.replaceChildren(routeView()); }
  finally { renderRecords = undefined; }
  if (focusName) document.querySelector(`input[name="${CSS.escape(focusName)}"][value="${CSS.escape(focusValue || "")}"]`)?.focus({ preventScroll: true });
}

function routeView() {
  if (state.route === "me") return personalView();
  if (state.route === "version") return shell([versionView(el)]);
  if (state.route === "external-ai" || state.route === "account" && productBuild.mode==='deweb') return shell([el('section',{class:'care-card'},[el('h2',{},state.route==='account'?'前往账号服务':'可选的链外 AI 服务'),el('p',{},'这个功能需要离开公开链上核心包，在 DegenDNA 正式域名使用。不会自动携带你的自查答案或本地记录；不同站点的本地存储彼此独立。'),el('a',{href:state.route==='account'?productBuild.accountPortal:productBuild.aiPortal,target:'_blank',rel:'noopener noreferrer'},'了解并前往正式网站')])]);
  if (state.route === "account") return shell([accountView(el,setRoute)]);
  if (state.route === 'play') return shell([playView(el)]);
  if (state.route === 'pretrade') return shell([pretradeView(el,{setRoute,openTool,openPractice,focusSection})]);
  if (state.route === 'habits') return shell([habitView(el,icon,{tab:state.habitTab,openTool,setRoute,focusSection})]);
  if (state.route === 'reset') return shell([resetView(el,state.resetTool,()=>setRoute('safety'),habitLinks(el,icon,openHabits,'reset'))]);
  if (state.route === 'privacy') return shell([privacyView(el,()=>{state.answers={};state.context={};state.lastResult=null;state.savedThisRun=false;state.practiceId='fomo';clearCareMemory();clearResetMemory();clearPlayMemory();})]);
  if (state.route === 'scenes') return libraryView('scenes');
  if (state.route === 'care') return shell([careTools(el, () => setRoute('safety'), () => setRoute('xiaojing'))]);
  if (state.route === "library") return libraryView();
  if (state.route === "trading") return shell([tradingView(el, icon, {
    selected: state.practiceId, select: id => { state.practiceId = id; },
    start: id => selectAssessment(id, 'assessment'), openTool, setRoute,
    habitNav:habitLinks(el,icon,openHabits,'trading'),
    plan:(topic,small)=>openHabitEditor(el,{topic,...practice[topic]},()=>openHabits(),{small})
  })]);
  if (state.route === "assessment") return assessmentView();
  if (state.route === "records") return recordsView();
  if (state.route === "safety") return safetyView();
  if (state.route === "method") return methodView();
  if (state.route === "about") return aboutView();
  return homeView();
}

render();
