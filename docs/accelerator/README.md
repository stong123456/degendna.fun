# DegenDNA 参赛实现与验收

## 目标用户与核心价值
面向被资讯、比较、冲动决定和持续建设压力困扰的成年交易者与 Web3 Builder。核心是匿名自查、说明依据与边界的解读、可执行行动和本机复盘，不承诺诊断、治疗、人格测量有效性或投资结果。

参赛主张：公开程序和解释规则可随链上版本核对，个人回答保持本机。TapeOut 用于可独立读取和核对的公开核心；邮箱身份与可选 AI 是链外服务。不把个人测评档案或身份凭证上传链。

## 网页和固定版本

| 检查对象 | 核对方式 |
| --- | --- |
| [正式站](https://degendna.fun/) | [网页清单](https://degendna.fun/release/manifest.json) 列出当前公开文件。2026-12-25 检查时首页和健康接口均返回 200，网页清单与主分支 `ea8e683` 一致 |
| 固定版 `4.2.101.tape` | X Layer 196，processor 101，circuit 4，容器 `0x07e0c049a3f1ba08fb5de8ab76369cd053af2e11`。2026-10-22 核验 26 个核心文件，另附清单和凭证。见[完整记录](../../public/release/published-deweb.json) |
| [只读网关](https://degendna-fun-web.fly.dev/) | 2026-12-25 复查返回 HTTP 503。[实时状态](https://degendna-fun-web.fly.dev/.tape/status)中的 `ready` 和 `activationVerified` 均为 false。两个节点在安全区块 `0x4bba74f` 均返回 `isContainerLive=false` |

固定版发布记录反映历史核验。访问网关还要求当前名称有效、两个节点达成一致且文件核验成功。未通过时保留 503，不能改用本地文件冒充链上版本。维护者可在名称管理端确认激活或续期条件。只读检查不会提交交易。

公开电路用于容器身份。测评解释在浏览器执行，个人答案不上链。正式站与独立网关的本机记录互不共享。

## 账号运行与维护
- 专用项目配置在忽略的.env.auth.local，线上用Fly secrets。Publishable key与服务端管理密钥分开，禁止把服务器密钥放进public、截图、仓库。
- 当前使用默认登录邮件，不要求改OTP模板。验证码升级暂停；scripts/configure-auth-email.mjs是未来维护工具，不在登录流程中执行。
- Site URL=https://degendna.fun；回跳允许 https://degendna.fun/auth/callback.html。本地测试需将 PUBLIC_SITE_URL 和授权回跳地址设为实际来源，默认端口为 8787。
- 优先PKCE，verifier只在HttpOnly cookie保存；兼容fragment会话时要求签名的同浏览器邮箱申请、远程核验身份并交换刷新令牌。回调立即清理地址参数，不记录凭证。
- 会话cookie生产环境使用Secure、HttpOnly、SameSite=Lax和__Host前缀。每次读取身份由Supabase验证；管理员权限只使用服务端UUID白名单。
- 注销需要10分钟内重新点击邮件链接验证身份，再输入DELETE。管理员本人先移交权限；不会自动删除本机记录或已下载文件。
- 账号资料只有邮箱、昵称、预设头像及认证时间/状态；不上传答案、草稿、报告、日记、Reset，不做跨设备私密记录同步。
- 进程内限流只覆盖当前实例，公开运营还需Supabase上游限流。未实现前端挑战前不得单独打开CAPTCHA后端开关。
- 曾发到聊天的临时管理令牌和服务器密钥应由维护者撤销/轮换；新凭证直接存本机受限文件，避免再次发送。

## 构建和核验

1. `npm run build:release` 更新网页清单及网页构建占位凭证。它不会改写 `published-deweb.json`。若修改了共享报告逻辑，还需重新构建小镜。
2. `npm run build:deweb` 会重新生成 `dist/deweb/`。核心包用 CSS 代替三张主题背景，账号和 AI 使用明确的站外入口。正式发布需追加 `-- --namespace <新版本目录>`，目录形如 `vYYYYMMDD-name`，不得覆盖既有版本。
3. 用 [prepare-upload.mjs](../../scripts/tapeout/prepare-upload.mjs) 生成未签名计划。版本化发布须指定 `--release-dir release/<新版本目录>`。核对网络、容器归属、文件路径、MIME、分块、费用和授权范围后，由持有人决定是否签署。先上传版本目录并回读，最后切换首页。
4. 用 [verify-deployment.mjs](../../scripts/tapeout/verify-deployment.mjs) 指定实际处理器、电路、目录和相同的 `--release-dir`。先将新凭证写到独立文件，保留上次核验记录。两个 RPC 必须覆盖同一安全区块并核对实现、激活状态和文件字节，不允许回退到 latest。
5. 核对新凭证及交易后，再一致更新 [网关固定参数](../../deweb-gateway.mjs)、[公开快照](../../public/release/published-deweb.json)和版本页交易链接。验证真实网关的三种主题、完整性、只读限制和账号、AI 离站提示。旧的打包文件、上传计划、预检结果只代表生成时状态。

## 历史证据

- 2026-10-22 名称激活交易 `0xbd2e9240657071aa0d0a993326516618c15651da398484d11e373c07056c6cd6`。当日网关核验通过。早期第三方网关曾改写首页，不能忽略字节差异。
- 邮箱链接登录、刷新和退出曾在正式域名完成验证。运营前需重新确认 SMTP 配额和告警。
- 已录制演示。没有独立专业审阅、用户访谈、付费验证或正式参赛提交完成的证据。研究与商业化条件见[计划](../product-lines/ROADMAP.md)。

## 大白话结果新版链上更新（2026-10-22）

公开核心已更新为 `reflection-20261022-v3`，包含26个核心文件；发布清单与核验凭证另计。采用 `mental-lab/v20261022-plain3/` 和 `release/v20261022-plain3/` 版本目录，先上传资源并回读，再原子替换小首页，避免覆盖旧版本程序。旧版固定区块仍可回读；正式站与DeWEB是不同构建，账号和AI仍在正式站独立处理。

- 新版releaseId：`1a99470e00f6767600c8e7b4072e18c748aa26abf76536febccb6edc8938fe75`。
- 核验快照：`0x4679e2e`，区块哈希 `0xd7b69e589fca0307b1cfef5725e843eada348d3683f40f8f0fc40b505401c1ff`。
- 公开凭证：`release/v20261022-plain3/deployment.json`，6835字节，SHA256 `167b99d6597bfb742459a1a43c48f34e027907c6f82a6f111064f0b3a80a1d5a`。
- 凭证交易：`0xb7ea1778c9b507e2d81c03ca5b9611a4a4804c8ffe9d102e29c59802844cc945`，双RPC成功且安全区块覆盖。
- 上传充值上限0.007 OKB；发布器显示上传Gas约0.003914 OKB。授权、凭证写入和退款另有少量Gas。临时钱包余款已退回，双RPC安全区块复核余额0、operator为零地址、canEdit=false；发布器提示临时私钥已删除。
- 源码测试159项、产品检查22项、版本目录本机浏览器检查122项通过。新版独立网关线上122项浏览器检查通过；28个公开文件HTTP字节一致，账号/认证/AI/未知路径404、写方法405，正式站29个公开文件与原清单一致且健康检查200。

历史证据保留在 [verified-deployment.json](verified-deployment.json)。初始上传 ZIP 含未发布的占位凭证，后续另写核验凭证，不能用初始 ZIP 的摘要代表最终站点。
