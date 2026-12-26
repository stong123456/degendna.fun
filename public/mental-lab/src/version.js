import { productBuild } from './build-mode.js';
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
  .map(v => v.toString(16).padStart(2, '0')).join('');

async function validManifest(manifest, mode) {
  if (manifest?.format !== 'degendna-public-release-v1' || manifest.mode !== mode ||
      !Array.isArray(manifest.modules) || !Array.isArray(manifest.files) ||
      !manifest.files.length || manifest.files.length > 128) return false;
  const { releaseId, ...payload } = manifest;
  if (await digest(new TextEncoder().encode(JSON.stringify(payload))) !== releaseId) return false;
  const paths = new Set();
  for (const file of manifest.files) {
    if (!file || typeof file.path !== 'string' || paths.has(file.path) || file.path.includes('..') ||
        !/^\/(?:index\.html|favicon\.ico|mental-lab\/[a-zA-Z0-9_./-]+\.(?:js|css|png)|mental-lab\/(?:v[0-9]{8}-[a-z0-9-]{1,32}\/)?vendor\/lucide-LICENSE)$/.test(file.path) ||
        !Number.isInteger(file.bytes) || file.bytes <= 0 || file.bytes > 8400000 ||
        !/^[a-f0-9]{64}$/.test(file.sha256)) return false;
    paths.add(file.path);
  }
  return paths.has('/index.html') && paths.has('/favicon.ico');
}

export async function validatePublishedRelease(m,r) {
  if (!await validManifest(m, 'deweb') || r?.format !== 'degendna-tapeout-deployment-v1' ||
      r.status !== 'verified' || r.chainId !== 196 || r.sourceReleaseId !== m.releaseId ||
      !Array.isArray(r.deployments) || !r.deployments.length) return false;
  return r.deployments.every(d=>/^0x[0-9a-fA-F]{40}$/.test(d.container)&&/^0x[0-9a-fA-F]{64}$/.test(d.blockHash)&&/^0x[0-9a-fA-F]+$/.test(d.block)&&Array.isArray(d.files)&&d.files.length===m.files.length&&new Set(d.files.map(f=>f.path)).size===m.files.length&&m.files.every(f=>d.files.some(v=>v.path===f.path&&v.sha256===f.sha256&&v.bytes===f.bytes&&v.status==='verified')));
}
export function versionView(el) {
  const root=el('section',{class:'version-workspace'});let manifest=null,published=null,publishedMessage='正在读取链上发布记录…',message='正在读取公开版本清单…',error='',busy=false,checks=[];
  function render(){root.replaceChildren(...[
    el('header',{class:'workspace-head'},[el('h2',{},'核对解读版本'),el('p',{},'查看公开题库、解释规则与程序文件；核对版本不会读取你的自查答案。')]),
    el('p',{class:'note-band'},'文件一致性只说明字节与公开清单相符，不能证明题库科学有效、解释准确或已经完成链上发布。注册、AI及个人答案不属于公开上链内容。'),
    el('p',{role:'status','aria-live':'polite'},message),error?el('p',{role:'alert'},error):null,
    manifest?el('section',{class:'care-card'},[
      el('h3',{},manifest.productVersion ? 'DegenDNA v'+manifest.productVersion : '本次公开版本'),el('p',{},`构建方式：${productBuild.mode==='deweb'?'DeWEB 静态核心包':'正式网站'}`),
      el('p',{},`清单标识：${manifest.releaseId}`),el('p',{},`清单生成依据：${manifest.sourceRevision}`),
      el('p',{},`解释规则：${manifest.interpretationVersion}；近期类型：${manifest.typeVersion}`),
      el('details',{},[el('summary',{},'各测评题库版本'),el('ul',{},manifest.modules.map(m=>el('li',{},`${m.title}：${m.version}，${m.scope}`)))]),
      el('button',{class:'primary',disabled:busy,onclick:async()=>{busy=true;error='';checks=[];message='正在核对公开文件…';render();try{
        // Limit in-flight response bodies and preserve the manifest's display order.
        for (let i = 0; i < manifest.files.length; i += 4) {
          const batch = await Promise.all(manifest.files.slice(i, i + 4).map(async file => {
            const response = await fetch(file.path, {cache:'no-store', credentials:'omit'});
            if (!response.ok) throw Error('未能读取公开文件。');
            const bytes = await response.arrayBuffer();
            return {path:file.path, match:bytes.byteLength === file.bytes && await digest(bytes) === file.sha256};
          }));
          checks.push(...batch);
        }
        message=checks.every(c=>c.match)?`已核对 ${checks.length} 个公开文件，均与本清单一致。清单本身的可信来源仍需你独立核对。`:'部分文件与清单不一致，请暂缓使用并核对更新状态。';
      }catch(e){message='公开文件核对尚未完成，请稍后重试。';error=e.message;}finally{busy=false;render();}}},busy?'正在核对公开文件…':'核对公开文件'),
      checks.length?el('ul',{},checks.map(c=>el('li',{},`${c.match?'一致':'不一致'} · ${c.path}`))):null,
      el('a',{href:'/release/manifest.json',download:'degendna-public-manifest.json'},'下载公开版本清单')
    ]):null,
    el('section',{class:'care-card'},[
      el('h3',{},'TapeOut / X Layer 发布记录'),
      el('p',{role:'status'},published?'公开核心已发布，以下是当时的双节点核验记录。网关当前是否可用，请查看实时状态。':publishedMessage),
      published?el('div',{},[
        el('p',{},`链上名称：${published.receipt.deployments[0].name}；网络：X Layer（196）`),
        el('p',{},`已发布解释规则：${published.manifest.interpretationVersion}；公开核心文件：${published.manifest.files.length} 个`),
        el('p',{},`链上版本标识：${published.manifest.releaseId}`),
        el('p',{},`核验记录时间：${published.receipt.verifiedAt}；固定区块：${published.receipt.deployments[0].block}`),
        el('p',{},'这是已发布固定版本的核验记录，不代表当前网页的每次修改已同步上链，也不代表题库科学有效。电路用于容器身份，不运行心理评分。'),
        el('p',{},[
          el('a',{href:'https://degendna-fun-web.fly.dev/.tape/status',target:'_blank',rel:'noopener noreferrer'},'查看网关实时状态'), ' · ',
          el('a',{href:'https://degendna-fun-web.fly.dev/',target:'_blank',rel:'noopener noreferrer'},'打开链上固定版'), ' · ',
          el('a',{href:productBuild.mode === 'web' ? '/release/published-deweb.json' : '/release/deployment.json',download:'degendna-deweb.json'},'下载公开核验凭证'),
          productBuild.mode === 'web' ? el('a',{href:'https://www.oklink.com/xlayer/tx/0xb7ea1778c9b507e2d81c03ca5b9611a4a4804c8ffe9d102e29c59802844cc945',target:'_blank',rel:'noopener noreferrer'},' · 在链浏览器核对发布交易') : null
        ])
      ]):null,
      el('p',{},'公开核心包包含程序、题库、说明和工具。邮箱账号由独立认证服务处理；个人数据默认留在当前浏览器。')
    ])
  ].filter(Boolean));}
  render();
  async function readJSON(path) {
    const response = await fetch(path, {cache:'no-store', credentials:'omit'});
    if (!response.ok) throw Error('暂时无法读取版本文件。');
    return response.json();
  }
  async function loadPublication() {
    try {
      const bundle = productBuild.mode === 'web'
        ? await readJSON('/release/published-deweb.json')
        : {format:'degendna-published-snapshot-v1', manifest, receipt:await readJSON('/release/deployment.json')};
      if (bundle.format !== 'degendna-published-snapshot-v1' ||
          !await validatePublishedRelease(bundle.manifest, bundle.receipt)) throw Error();
      published = bundle;
    } catch {
      publishedMessage = '暂时无法读取或核验发布记录，不能据此判断是否已发布。';
    }
    render();
  }
  if (productBuild.mode === 'web') loadPublication();
  readJSON('/release/manifest.json').then(async data => {
    if (!await validManifest(data, productBuild.mode)) throw Error('清单内容或版本标识校验失败。');
    manifest = data;
    message = '公开版本清单已读取。可按需要核对全部公开文件。';
    render();
    if (productBuild.mode === 'deweb') loadPublication();
  }).catch(e => {
    error = e.message;
    message = '未能读取版本信息，不影响你查看现有自查内容。';
    if (productBuild.mode === 'deweb') publishedMessage = '缺少有效清单，无法核验发布记录。';
    render();
  });
  return root;
}
